import { and, count, eq, isNull, or } from "drizzle-orm";

import { block, friendship, profile } from "@/db/auth/social";
import { authDb } from "@/lib/auth/db";
import { getRequestUser } from "@/lib/auth/server";
import { notify } from "@/lib/push/server";
import { INVITE_REWARDS, INVITE_WINDOW_DAYS } from "@stickere/shared/social/growth";
import {
  MAX_PENDING_REQUESTS,
  isInviteCode,
  normalizeHandle,
  type FriendStatus,
} from "@stickere/shared/social/rules";
import {
  ensureProfile,
  fail,
  isBlocked,
  json,
  notFound,
  pair,
  pairWhere,
  people,
  readJson,
  unauthorized,
} from "@/lib/social/server";

/** Friends, requests both ways, and the people this user blocked. */
export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  await ensureProfile(user.id, user.name);

  const rows = await authDb
    .select()
    .from(friendship)
    .where(or(eq(friendship.userLow, user.id), eq(friendship.userHigh, user.id)));
  const blocked = await authDb
    .select({ id: block.blockedId })
    .from(block)
    .where(eq(block.blockerId, user.id));

  const other = (row: (typeof rows)[number]) => (row.userLow === user.id ? row.userHigh : row.userLow);
  const known = await people([...rows.map(other), ...blocked.map((row) => row.id)]);
  const list = (filter: (row: (typeof rows)[number]) => boolean) =>
    rows
      .filter(filter)
      .map((row) => known.get(other(row)))
      .filter((person) => person !== undefined)
      .sort((a, b) => a.name.localeCompare(b.name));

  return json({
    friends: list((row) => row.status === "accepted"),
    incoming: list((row) => row.status === "pending" && row.requesterId !== user.id),
    outgoing: list((row) => row.status === "pending" && row.requesterId === user.id),
    blocked: blocked.map((row) => known.get(row.id)).filter((person) => person !== undefined),
  });
}

/**
 * A new account that joins through someone's invite link counts toward that person's invite rewards. Only once per
 * account, and only in its first days, so old friends swapping links don't count.
 */
async function creditInvite(user: { id: string; createdAt: Date }, inviterId: string) {
  if (Date.now() - new Date(user.createdAt).getTime() > INVITE_WINDOW_DAYS * 24 * 60 * 60 * 1000) return;
  const [credited] = await authDb
    .update(profile)
    .set({ invitedBy: inviterId })
    .where(and(eq(profile.userId, user.id), isNull(profile.invitedBy)))
    .returning({ userId: profile.userId });
  if (!credited) return;
  const [{ joined }] = await authDb.select({ joined: count() }).from(profile).where(eq(profile.invitedBy, inviterId));
  const reward = INVITE_REWARDS.find((item) => item.joins === joined);
  if (reward) {
    await notify([inviterId], {
      title: "Invite reward unlocked",
      body: `${joined === 1 ? "A friend" : `${joined} friends`} joined with your invite. You unlocked the ${reward.label}!`,
      url: "/friends",
    });
  }
}

/**
 * Adds a friend. `{ handle }` sends a request (or accepts theirs, if they asked first). `{ code }` comes from an
 * invite link the other person shared, so it makes the friendship straight away.
 */
export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const body = await readJson<{ handle: string; code: string }>(request);
  const me = await ensureProfile(user.id, user.name);

  const byCode = typeof body?.code === "string";
  let target: { userId: string } | undefined;
  if (byCode) {
    const code = body!.code!.trim().toLowerCase();
    if (!isInviteCode(code)) return notFound();
    [target] = await authDb.select({ userId: profile.userId }).from(profile).where(eq(profile.inviteCode, code));
  } else if (typeof body?.handle === "string") {
    const handle = normalizeHandle(body.handle);
    [target] = await authDb.select({ userId: profile.userId }).from(profile).where(eq(profile.handle, handle));
  } else {
    return fail("INVALID_REQUEST", 400);
  }
  // Someone who blocked you, or whom you blocked, can't be found: the same answer as a handle nobody has.
  if (!target || (await isBlocked(user.id, target.userId))) return notFound();
  if (target.userId === user.id) return fail("SELF", 400);

  if (byCode) await creditInvite(user, target.userId);

  const [existing] = await authDb.select().from(friendship).where(pairWhere(user.id, target.userId));
  const status = (value: FriendStatus) => json({ status: value });
  if (existing?.status === "accepted") return status("friends");

  const accept = async () => {
    await authDb
      .update(friendship)
      .set({ status: "accepted" })
      .where(pairWhere(user.id, target!.userId));
    await notify([target!.userId], {
      title: "New friend",
      body: `${user.name} (@${me.handle}) is now your friend on Stickerê.`,
      url: "/friends",
    });
    return status("friends");
  };

  if (existing && (byCode || existing.requesterId !== user.id)) return accept();
  if (existing) return status("requested");

  if (!byCode) {
    const [{ pending }] = await authDb
      .select({ pending: count() })
      .from(friendship)
      .where(and(eq(friendship.requesterId, user.id), eq(friendship.status, "pending")));
    if (pending >= MAX_PENDING_REQUESTS) return fail("TOO_MANY_REQUESTS", 429);
  }

  await authDb
    .insert(friendship)
    .values({ ...pair(user.id, target.userId), requesterId: user.id, status: byCode ? "accepted" : "pending" })
    .onConflictDoNothing();
  await notify([target.userId], {
    title: byCode ? "New friend" : "Friend request",
    body: byCode
      ? `${user.name} (@${me.handle}) joined you on Stickerê with your invite.`
      : `${user.name} (@${me.handle}) wants to be friends on Stickerê.`,
    url: "/friends",
  });
  return status(byCode ? "friends" : "requested");
}
