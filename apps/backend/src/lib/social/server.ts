import { and, eq, inArray, or } from "drizzle-orm";

import { user } from "@/db/auth/schema";
import { block, friendship, profile } from "@/db/auth/social";
import { authDb } from "@/lib/auth/db";

import { handleBase, makeInviteCode, type Person } from "@stickere/shared/social/rules";

/**
 * Server-only helpers for the friends graph, shared by the `/api/friends`, `/api/packs` and link routes.
 */

/** A friendship row stores the pair smallest id first. */
export const pair = (a: string, b: string) => (a < b ? { userLow: a, userHigh: b } : { userLow: b, userHigh: a });

export const pairWhere = (a: string, b: string) => {
  const { userLow, userHigh } = pair(a, b);
  return and(eq(friendship.userLow, userLow), eq(friendship.userHigh, userHigh));
};

const randomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));

/** The user's profile, made on first use with a handle from their name and a fresh invite code. */
export async function ensureProfile(userId: string, name: string) {
  const [existing] = await authDb.select().from(profile).where(eq(profile.userId, userId));
  if (existing) return existing;
  const base = handleBase(name);
  for (let attempt = 0; attempt < 8; attempt++) {
    // The plain name first, then with a few random digits until one is free.
    const suffix = attempt === 0 ? "" : String(1000 + (new DataView(randomBytes(4).buffer).getUint32(0) % 9000));
    const [created] = await authDb
      .insert(profile)
      .values({ userId, handle: `${base}${suffix}`, inviteCode: makeInviteCode(randomBytes(16)) })
      .onConflictDoNothing()
      .returning();
    if (created) return created;
    // Another request may have made this user's profile in the meantime.
    const [raced] = await authDb.select().from(profile).where(eq(profile.userId, userId));
    if (raced) return raced;
  }
  throw new Error("Could not find a free handle");
}

/** People by id, as the API may show them (name and handle, never the email). */
export async function people(ids: string[]): Promise<Map<string, Person>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rows = await authDb
    .select({ id: user.id, name: user.name, handle: profile.handle })
    .from(user)
    .leftJoin(profile, eq(profile.userId, user.id))
    .where(inArray(user.id, unique));
  return new Map(rows.map((row) => [row.id, { id: row.id, name: row.name, handle: row.handle ?? "" }]));
}

/** Ids of everyone the user is friends with (accepted both ways). */
export async function friendIds(userId: string) {
  const rows = await authDb
    .select({ userLow: friendship.userLow, userHigh: friendship.userHigh })
    .from(friendship)
    .where(
      and(
        eq(friendship.status, "accepted"),
        or(eq(friendship.userLow, userId), eq(friendship.userHigh, userId)),
      ),
    );
  return rows.map((row) => (row.userLow === userId ? row.userHigh : row.userLow));
}

export async function areFriends(a: string, b: string) {
  if (a === b) return false;
  const [row] = await authDb
    .select({ status: friendship.status })
    .from(friendship)
    .where(pairWhere(a, b));
  return row?.status === "accepted";
}

/** Whether either person blocked the other. */
export async function isBlocked(a: string, b: string) {
  const [row] = await authDb
    .select({ blockerId: block.blockerId })
    .from(block)
    .where(
      or(
        and(eq(block.blockerId, a), eq(block.blockedId, b)),
        and(eq(block.blockerId, b), eq(block.blockedId, a)),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export const json = (body: unknown, status = 200) => Response.json(body, { status });
export const fail = (error: string, status: number) => Response.json({ error }, { status });
export const unauthorized = () => fail("UNAUTHORIZED", 401);
export const notFound = () => fail("NOT_FOUND", 404);

/** The request body as JSON, or null when it isn't JSON at all. */
export async function readJson<T>(request: Request): Promise<Partial<T> | null> {
  try {
    const body = (await request.json()) as unknown;
    return body && typeof body === "object" ? (body as Partial<T>) : null;
  } catch {
    return null;
  }
}

/** Everyone this user blocked or was blocked by: hidden from each other everywhere. */
export async function blockedIds(userId: string) {
  const rows = await authDb
    .select({ blockerId: block.blockerId, blockedId: block.blockedId })
    .from(block)
    .where(or(eq(block.blockerId, userId), eq(block.blockedId, userId)));
  return new Set(rows.map((row) => (row.blockerId === userId ? row.blockedId : row.blockerId)));
}
