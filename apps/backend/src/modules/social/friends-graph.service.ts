import { Inject, Injectable } from "@nestjs/common";
import { and, eq, inArray, or } from "drizzle-orm";

import { AUTH_DB, type Database } from "@/database/database.tokens";
import { user } from "@/database/schema/auth";
import { block, friendship, profile } from "@/database/schema/social";
import { handleBase, makeInviteCode, type Person } from "@stickere/shared/social/rules";

/** A friendship row stores the pair smallest id first. */
export const pair = (a: string, b: string) => (a < b ? { userLow: a, userHigh: b } : { userLow: b, userHigh: a });

export const pairWhere = (a: string, b: string) => {
  const { userLow, userHigh } = pair(a, b);
  return and(eq(friendship.userLow, userLow), eq(friendship.userHigh, userHigh));
};

const randomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));

export type ProfileRow = typeof profile.$inferSelect;

/**
 * The friends graph: profiles, who is friends with whom, and blocks. Every area that decides who sees what (packs,
 * challenges, drops, creator pages) asks this service.
 */
@Injectable()
export class FriendsGraphService {
  constructor(@Inject(AUTH_DB) private readonly authDb: Database) {}

  /** The user's profile, made on first use with a handle from their name and a fresh invite code. */
  async ensureProfile(userId: string, name: string): Promise<ProfileRow> {
    const [existing] = await this.authDb.select().from(profile).where(eq(profile.userId, userId));
    if (existing) return existing;
    const base = handleBase(name);
    for (let attempt = 0; attempt < 8; attempt++) {
      // The plain name first, then with a few random digits until one is free.
      const suffix = attempt === 0 ? "" : String(1000 + (new DataView(randomBytes(4).buffer).getUint32(0) % 9000));
      const [created] = await this.authDb
        .insert(profile)
        .values({ userId, handle: `${base}${suffix}`, inviteCode: makeInviteCode(randomBytes(16)) })
        .onConflictDoNothing()
        .returning();
      if (created) return created;
      // Another request may have made this user's profile in the meantime.
      const [raced] = await this.authDb.select().from(profile).where(eq(profile.userId, userId));
      if (raced) return raced;
    }
    throw new Error("Could not find a free handle");
  }

  /** People by id, as the API may show them (name and handle, never the email). */
  async people(ids: string[]): Promise<Map<string, Person>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const rows = await this.authDb
      .select({ id: user.id, name: user.name, handle: profile.handle })
      .from(user)
      .leftJoin(profile, eq(profile.userId, user.id))
      .where(inArray(user.id, unique));
    return new Map(rows.map((row) => [row.id, { id: row.id, name: row.name, handle: row.handle ?? "" }]));
  }

  /** Ids of everyone the user is friends with (accepted both ways). */
  async friendIds(userId: string) {
    const rows = await this.authDb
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

  async areFriends(a: string, b: string) {
    if (a === b) return false;
    const [row] = await this.authDb.select({ status: friendship.status }).from(friendship).where(pairWhere(a, b));
    return row?.status === "accepted";
  }

  /** Whether either person blocked the other. */
  async isBlocked(a: string, b: string) {
    const [row] = await this.authDb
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

  /** Everyone this user blocked or was blocked by: hidden from each other everywhere. */
  async blockedIds(userId: string) {
    const rows = await this.authDb
      .select({ blockerId: block.blockerId, blockedId: block.blockedId })
      .from(block)
      .where(or(eq(block.blockerId, userId), eq(block.blockedId, userId)));
    return new Set(rows.map((row) => (row.blockerId === userId ? row.blockedId : row.blockerId)));
  }

  /** The viewer's circle: their friends and the people blocked either way. */
  async circleOf(viewerId: string) {
    const [friends, blocked] = await Promise.all([this.friendIds(viewerId), this.blockedIds(viewerId)]);
    return { friends: new Set(friends), blocked };
  }
}

export type Circle = Awaited<ReturnType<FriendsGraphService["circleOf"]>>;
