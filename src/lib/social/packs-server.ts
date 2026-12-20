import { asc, count, eq, inArray } from "drizzle-orm";

import { sharedPack, sharedSticker } from "@/db/backup/schema";
import { backupDb } from "@/lib/backup/server";

import type {
  SharedPackDetail,
  SharedPackSummary,
  SharedStickerInfo,
} from "./rules";
import { areFriends, friendIds, isBlocked, people } from "./server";

/** Server-only: who may see and add to a shared pack, and how packs look in the API. */

export type PackRow = typeof sharedPack.$inferSelect;

/**
 * Whether `viewerId` (null when signed out) may see the pack: its owner, the owner's friends, or for a public pack
 * anyone with the link. Blocks, and hiding after reports, win over everything.
 */
export async function canView(pack: PackRow, viewerId: string | null) {
  if (viewerId === pack.ownerId) return true;
  // Hidden after reports: only the owner sees it until it is reviewed.
  if (pack.hidden) return false;
  if (viewerId && (await isBlocked(viewerId, pack.ownerId))) return false;
  if (pack.visibility === "public") return true;
  return viewerId !== null && (await areFriends(viewerId, pack.ownerId));
}

export async function canAdd(pack: PackRow, viewerId: string | null) {
  if (!viewerId) return false;
  if (viewerId === pack.ownerId) return true;
  return (
    pack.friendsCanAdd &&
    (await areFriends(viewerId, pack.ownerId)) &&
    !(await isBlocked(viewerId, pack.ownerId))
  );
}

export async function findPack(id: string) {
  const [pack] = await backupDb
    .select()
    .from(sharedPack)
    .where(eq(sharedPack.id, id));
  return pack ?? null;
}

/** Packs this user shared, then their friends' packs, newest change first. */
export async function packsFor(userId: string): Promise<SharedPackSummary[]> {
  const friends = await friendIds(userId);
  const packs = await backupDb
    .select()
    .from(sharedPack)
    .where(inArray(sharedPack.ownerId, [userId, ...friends]));
  return summarize(
    packs.filter((pack) => pack.ownerId === userId || !pack.hidden),
    userId,
  );
}

export async function summarize(
  packs: PackRow[],
  viewerId: string | null,
  { sort = true }: { sort?: boolean } = {},
): Promise<SharedPackSummary[]> {
  if (packs.length === 0) return [];
  const ids = packs.map((pack) => pack.id);
  const counts = await backupDb
    .select({ packId: sharedSticker.packId, stickers: count() })
    .from(sharedSticker)
    .where(inArray(sharedSticker.packId, ids))
    .groupBy(sharedSticker.packId);
  const firsts = await backupDb
    .selectDistinctOn([sharedSticker.packId], {
      packId: sharedSticker.packId,
      id: sharedSticker.id,
    })
    .from(sharedSticker)
    .where(inArray(sharedSticker.packId, ids))
    .orderBy(
      sharedSticker.packId,
      asc(sharedSticker.position),
      asc(sharedSticker.createdAt),
    );
  const owners = await people(packs.map((pack) => pack.ownerId));
  const countOf = new Map(counts.map((row) => [row.packId, row.stickers]));
  const coverOf = new Map(firsts.map((row) => [row.packId, row.id]));

  const summaries = packs.map((pack) => ({
    id: pack.id,
    name: pack.name,
    visibility: pack.visibility,
    friendsCanAdd: pack.friendsCanAdd,
    listed: pack.listed,
    hidden: pack.hidden,
    saveCount: pack.saveCount,
    owner: owners.get(pack.ownerId) ?? {
      id: pack.ownerId,
      name: "Someone",
      handle: "",
    },
    isMine: pack.ownerId === viewerId,
    stickerCount: countOf.get(pack.id) ?? 0,
    coverStickerId: coverOf.get(pack.id) ?? null,
    updatedAt: pack.updatedAt.toISOString(),
  }));
  return sort
    ? summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    : summaries;
}

const stickerColumns = {
  id: sharedSticker.id,
  name: sharedSticker.name,
  emojis: sharedSticker.emojis,
  mimeType: sharedSticker.mimeType,
  width: sharedSticker.width,
  height: sharedSticker.height,
  soundDurationMs: sharedSticker.soundDurationMs,
  authorId: sharedSticker.authorId,
  remixOfAuthorId: sharedSticker.remixOfAuthorId,
  position: sharedSticker.position,
  createdAt: sharedSticker.createdAt,
};

export async function detail(
  pack: PackRow,
  viewerId: string | null,
): Promise<SharedPackDetail> {
  const [summary] = await summarize([pack], viewerId);
  const rows = await backupDb
    .select(stickerColumns)
    .from(sharedSticker)
    .where(eq(sharedSticker.packId, pack.id))
    .orderBy(asc(sharedSticker.position), asc(sharedSticker.createdAt));
  const known = await people(
    rows.flatMap((row) =>
      row.remixOfAuthorId
        ? [row.authorId, row.remixOfAuthorId]
        : [row.authorId],
    ),
  );
  const someone = (id: string) =>
    known.get(id) ?? { id, name: "Someone", handle: "" };
  const stickers: SharedStickerInfo[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    emojis: row.emojis,
    mimeType: row.mimeType,
    width: row.width,
    height: row.height,
    soundDurationMs: row.soundDurationMs,
    author: someone(row.authorId),
    remixOf: row.remixOfAuthorId ? someone(row.remixOfAuthorId) : null,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
  }));
  return { ...summary, canAdd: await canAdd(pack, viewerId), stickers };
}

/** A short random id for links: 12 characters, letters and digits. */
export function newShareId() {
  const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(
    crypto.getRandomValues(new Uint8Array(12)),
    (byte) => alphabet[byte % alphabet.length],
  ).join("");
}
