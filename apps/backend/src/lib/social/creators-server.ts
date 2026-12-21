import { and, desc, eq, inArray } from "drizzle-orm";

import { user } from "@/db/auth/schema";
import { profile } from "@/db/auth/social";
import { sharedPack } from "@/db/backup/schema";
import { authDb } from "@/lib/auth/db";
import { backupDb } from "@/lib/backup/server";

import { DISCOVER_PAGE, type CreatorPage } from "@stickere/shared/social/growth";
import { canView, summarize } from "./packs-server";
import { normalizeHandle } from "@stickere/shared/social/rules";
import { areFriends, blockedIds, isBlocked } from "./server";

/** Server-only: creator pages (opt-in, public profiles) and Discover (listed public packs of public creators). */

export async function findCreator(handle: string) {
  const [row] = await authDb
    .select({ userId: profile.userId, handle: profile.handle, bio: profile.bio, isPublic: profile.isPublic, name: user.name })
    .from(profile)
    .innerJoin(user, eq(user.id, profile.userId))
    .where(eq(profile.handle, normalizeHandle(handle)));
  return row ?? null;
}

type Creator = NonNullable<Awaited<ReturnType<typeof findCreator>>>;

/** Yourself, friends, and anyone at all for a public profile. Never across a block. */
export async function canSeeCreator(creator: Creator, viewerId: string | null) {
  if (viewerId === creator.userId) return true;
  if (viewerId && (await isBlocked(viewerId, creator.userId))) return false;
  return creator.isPublic || (viewerId !== null && (await areFriends(viewerId, creator.userId)));
}

export const creatorPage = (creator: Creator, viewerId: string | null): CreatorPage => ({
  person: { id: creator.userId, name: creator.name, handle: creator.handle },
  bio: creator.bio,
  isPublic: creator.isPublic,
  isMe: viewerId === creator.userId,
});

/** The creator's packs the viewer may open, newest first. */
export async function creatorPacks(creator: Creator, viewerId: string | null) {
  const packs = await backupDb.select().from(sharedPack).where(eq(sharedPack.ownerId, creator.userId));
  const visible = [];
  for (const pack of packs) if (await canView(pack, viewerId)) visible.push(pack);
  return summarize(visible, viewerId);
}

/** Listed public packs by public creators, the most saved first. Nothing from people blocked either way. */
export async function discoverPacks(viewerId: string | null) {
  const blocked = viewerId ? await blockedIds(viewerId) : new Set<string>();
  const candidates = await backupDb
    .select()
    .from(sharedPack)
    .where(and(eq(sharedPack.listed, true), eq(sharedPack.visibility, "public"), eq(sharedPack.hidden, false)))
    .orderBy(desc(sharedPack.saveCount), desc(sharedPack.updatedAt))
    .limit(DISCOVER_PAGE * 2);
  const owners = [...new Set(candidates.map((pack) => pack.ownerId))];
  const publicOwners = owners.length
    ? await authDb
        .select({ userId: profile.userId })
        .from(profile)
        .where(and(inArray(profile.userId, owners), eq(profile.isPublic, true)))
    : [];
  const allowed = new Set(publicOwners.map((row) => row.userId));
  const packs = candidates
    .filter((pack) => allowed.has(pack.ownerId) && !blocked.has(pack.ownerId))
    .slice(0, DISCOVER_PAGE);
  return summarize(packs, viewerId, { sort: false });
}
