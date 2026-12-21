import { Inject, Injectable } from "@nestjs/common";
import { and, count, eq, isNull, or } from "drizzle-orm";

import { ApiError, invalidRequest, notFound } from "@/common/api-error";
import type { SessionUser } from "@/common/session-user";
import { AUTH_DB, type Database } from "@/database/database.tokens";
import { user as users } from "@/database/schema/auth";
import { block, friendship, profile } from "@/database/schema/social";
import { PushService } from "@/modules/push/push.service";
import { INVITE_REWARDS, INVITE_WINDOW_DAYS } from "@stickere/shared/social/growth";
import { MAX_PENDING_REQUESTS, isInviteCode, normalizeHandle, type FriendStatus } from "@stickere/shared/social/rules";

import { FRIEND_ACTIONS, type AddFriendDto, type FriendActionDto } from "./dto/social.dto";
import { FriendsGraphService, pair, pairWhere } from "./friends-graph.service";

@Injectable()
export class FriendsService {
  constructor(
    @Inject(AUTH_DB) private readonly authDb: Database,
    private readonly graph: FriendsGraphService,
    private readonly push: PushService,
  ) {}

  /** Friends, requests both ways, and the people this user blocked. */
  async list(user: SessionUser) {
    await this.graph.ensureProfile(user.id, user.name);
    const rows = await this.authDb
      .select()
      .from(friendship)
      .where(or(eq(friendship.userLow, user.id), eq(friendship.userHigh, user.id)));
    const blocked = await this.authDb.select({ id: block.blockedId }).from(block).where(eq(block.blockerId, user.id));

    const other = (row: (typeof rows)[number]) => (row.userLow === user.id ? row.userHigh : row.userLow);
    const known = await this.graph.people([...rows.map(other), ...blocked.map((row) => row.id)]);
    const list = (filter: (row: (typeof rows)[number]) => boolean) =>
      rows
        .filter(filter)
        .map((row) => known.get(other(row)))
        .filter((person) => person !== undefined)
        .sort((a, b) => a.name.localeCompare(b.name));

    return {
      friends: list((row) => row.status === "accepted"),
      incoming: list((row) => row.status === "pending" && row.requesterId !== user.id),
      outgoing: list((row) => row.status === "pending" && row.requesterId === user.id),
      blocked: blocked.map((row) => known.get(row.id)).filter((person) => person !== undefined),
    };
  }

  /**
   * A new account that joins through someone's invite link counts toward that person's invite rewards. Only once per
   * account, and only in its first days, so old friends swapping links don't count.
   */
  private async creditInvite(user: SessionUser, inviterId: string) {
    if (Date.now() - new Date(user.createdAt).getTime() > INVITE_WINDOW_DAYS * 24 * 60 * 60 * 1000) return;
    const [credited] = await this.authDb
      .update(profile)
      .set({ invitedBy: inviterId })
      .where(and(eq(profile.userId, user.id), isNull(profile.invitedBy)))
      .returning({ userId: profile.userId });
    if (!credited) return;
    const [{ joined }] = await this.authDb
      .select({ joined: count() })
      .from(profile)
      .where(eq(profile.invitedBy, inviterId));
    const reward = INVITE_REWARDS.find((item) => item.joins === joined);
    if (reward) {
      await this.push.notify([inviterId], {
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
  async add(user: SessionUser, body: AddFriendDto): Promise<{ status: FriendStatus }> {
    const me = await this.graph.ensureProfile(user.id, user.name);

    const byCode = typeof body?.code === "string";
    let target: { userId: string } | undefined;
    if (typeof body?.code === "string") {
      const code = body.code.trim().toLowerCase();
      if (!isInviteCode(code)) throw notFound();
      [target] = await this.authDb.select({ userId: profile.userId }).from(profile).where(eq(profile.inviteCode, code));
    } else if (typeof body?.handle === "string") {
      const handle = normalizeHandle(body.handle);
      [target] = await this.authDb.select({ userId: profile.userId }).from(profile).where(eq(profile.handle, handle));
    } else {
      throw invalidRequest();
    }
    // Someone who blocked you, or whom you blocked, can't be found: the same answer as a handle nobody has.
    if (!target || (await this.graph.isBlocked(user.id, target.userId))) throw notFound();
    const targetId = target.userId;
    if (targetId === user.id) throw new ApiError("SELF", 400);

    if (byCode) await this.creditInvite(user, targetId);

    const [existing] = await this.authDb.select().from(friendship).where(pairWhere(user.id, targetId));
    if (existing?.status === "accepted") return { status: "friends" };

    if (existing && (byCode || existing.requesterId !== user.id)) {
      await this.authDb.update(friendship).set({ status: "accepted" }).where(pairWhere(user.id, targetId));
      await this.push.notify([targetId], {
        title: "New friend",
        body: `${user.name} (@${me.handle}) is now your friend on Stickerê.`,
        url: "/friends",
      });
      return { status: "friends" };
    }
    if (existing) return { status: "requested" };

    if (!byCode) {
      const [{ pending }] = await this.authDb
        .select({ pending: count() })
        .from(friendship)
        .where(and(eq(friendship.requesterId, user.id), eq(friendship.status, "pending")));
      if (pending >= MAX_PENDING_REQUESTS) throw new ApiError("TOO_MANY_REQUESTS", 429);
    }

    await this.authDb
      .insert(friendship)
      .values({ ...pair(user.id, targetId), requesterId: user.id, status: byCode ? "accepted" : "pending" })
      .onConflictDoNothing();
    await this.push.notify([targetId], {
      title: byCode ? "New friend" : "Friend request",
      body: byCode
        ? `${user.name} (@${me.handle}) joined you on Stickerê with your invite.`
        : `${user.name} (@${me.handle}) wants to be friends on Stickerê.`,
      url: "/friends",
    });
    return { status: byCode ? "friends" : "requested" };
  }

  /** Answers a request, removes a friend, or blocks and unblocks someone. `id` is the other person's user id. */
  async act(user: SessionUser, id: string, body: FriendActionDto): Promise<{ status: FriendStatus | "blocked" }> {
    const action = FRIEND_ACTIONS.find((item) => item === body?.action);
    if (!action) throw invalidRequest();
    if (id === user.id) throw new ApiError("SELF", 400);

    const [row] = await this.authDb.select().from(friendship).where(pairWhere(user.id, id));
    const incoming = row?.status === "pending" && row.requesterId === id;
    const outgoing = row?.status === "pending" && row.requesterId === user.id;

    switch (action) {
      case "accept": {
        if (!incoming) throw notFound();
        await this.authDb.update(friendship).set({ status: "accepted" }).where(pairWhere(user.id, id));
        const me = await this.graph.ensureProfile(user.id, user.name);
        await this.push.notify([id], {
          title: "Friend request accepted",
          body: `${user.name} (@${me.handle}) accepted your friend request.`,
          url: "/friends",
        });
        return { status: "friends" };
      }
      case "decline":
      case "cancel":
      case "remove": {
        const allowed = action === "decline" ? incoming : action === "cancel" ? outgoing : row?.status === "accepted";
        if (!allowed) throw notFound();
        await this.authDb.delete(friendship).where(pairWhere(user.id, id));
        return { status: "none" };
      }
      case "block": {
        const [exists] = await this.authDb.select({ id: users.id }).from(users).where(eq(users.id, id));
        if (!exists) throw notFound();
        await this.authDb.insert(block).values({ blockerId: user.id, blockedId: id }).onConflictDoNothing();
        // Blocking ends the friendship and any request either way.
        await this.authDb.delete(friendship).where(pairWhere(user.id, id));
        return { status: "blocked" };
      }
      case "unblock": {
        const removed = await this.authDb
          .delete(block)
          .where(and(eq(block.blockerId, user.id), eq(block.blockedId, id)))
          .returning({ id: block.blockedId });
        if (!removed.length) throw notFound();
        return { status: "none" };
      }
    }
  }
}
