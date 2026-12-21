import { and, eq, gt, inArray } from "drizzle-orm";

import { dropCollect, stickerDrop } from "@/db/backup/schema";
import { backupDb } from "@/lib/backup/server";

import type { DropInfo } from "@stickere/shared/social/growth";
import { blockedIds, friendIds, people } from "./server";

/**
 * Server-only. Sticker drops are for friends only: friends see where a drop is, and the picture opens for someone who
 * collected it there. Expired drops are treated as gone.
 */

export type DropRow = typeof stickerDrop.$inferSelect;

export async function findDrop(id: string) {
  const [drop] = await backupDb
    .select()
    .from(stickerDrop)
    .where(and(eq(stickerDrop.id, id), gt(stickerDrop.expiresAt, new Date())));
  return drop ?? null;
}

/** The author, or a friend of theirs who isn't blocked either way. */
export async function canSeeDrop(drop: DropRow, viewerId: string) {
  if (drop.authorId === viewerId) return true;
  const [friends, blocked] = await Promise.all([friendIds(viewerId), blockedIds(viewerId)]);
  return friends.includes(drop.authorId) && !blocked.has(drop.authorId);
}

export async function hasCollected(dropId: string, userId: string) {
  return (await backupDb.$count(dropCollect, and(eq(dropCollect.dropId, dropId), eq(dropCollect.userId, userId)))) > 0;
}

type DropListRow = Omit<DropRow, "image">;

const dropColumns = {
  id: stickerDrop.id,
  authorId: stickerDrop.authorId,
  name: stickerDrop.name,
  mimeType: stickerDrop.mimeType,
  width: stickerDrop.width,
  height: stickerDrop.height,
  latitude: stickerDrop.latitude,
  longitude: stickerDrop.longitude,
  expiresAt: stickerDrop.expiresAt,
  createdAt: stickerDrop.createdAt,
};

export async function describeDrops(rows: DropListRow[], viewerId: string): Promise<DropInfo[]> {
  if (rows.length === 0) return [];
  const [authors, collected] = await Promise.all([
    people(rows.map((row) => row.authorId)),
    backupDb
      .select({ dropId: dropCollect.dropId })
      .from(dropCollect)
      .where(
        and(
          eq(dropCollect.userId, viewerId),
          inArray(
            dropCollect.dropId,
            rows.map((row) => row.id),
          ),
        ),
      ),
  ]);
  const mine = new Set(collected.map((row) => row.dropId));
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    author: authors.get(row.authorId) ?? { id: row.authorId, name: "Someone", handle: "" },
    isMine: row.authorId === viewerId,
    latitude: row.latitude,
    longitude: row.longitude,
    collected: mine.has(row.id),
    mimeType: row.mimeType,
    width: row.width,
    height: row.height,
    expiresAt: row.expiresAt.toISOString(),
  }));
}

/** The user's own live drops and their friends', newest first. */
export async function dropsFor(viewerId: string) {
  const [friends, blocked] = await Promise.all([friendIds(viewerId), blockedIds(viewerId)]);
  const authors = [viewerId, ...friends.filter((id) => !blocked.has(id))];
  const rows = await backupDb
    .select(dropColumns)
    .from(stickerDrop)
    .where(and(inArray(stickerDrop.authorId, authors), gt(stickerDrop.expiresAt, new Date())))
    .limit(300);
  rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return describeDrops(rows, viewerId);
}
