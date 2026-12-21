import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, inArray } from "drizzle-orm";

import { ApiError, notFound } from "@/common/api-error";
import type { SessionUser } from "@/common/session-user";
import { BACKUP_DB, type Database } from "@/database/database.tokens";
import { backup } from "@/database/schema/backup";
import { BACKUP_EXTENSION, BackupFormatError, MAX_BACKUP_BYTES, readManifest } from "@stickere/shared/backup/format";

/** Every signed-in user can keep a few `.backup` files in the online database. Older ones are dropped on upload. */
const KEEP = 5;

const summary = {
  id: backup.id,
  fileName: backup.fileName,
  size: backup.size,
  packCount: backup.packCount,
  stickerCount: backup.stickerCount,
  createdAt: backup.createdAt,
};

const mine = (id: string, userId: string) => and(eq(backup.id, id), eq(backup.userId, userId));

/** Online backups: `.backup` files kept in the backup database, a few per user. */
@Injectable()
export class BackupService {
  constructor(@Inject(BACKUP_DB) private readonly backupDb: Database) {}

  /** The user's backups, newest first (no file data). */
  async list(user: SessionUser) {
    const rows = await this.backupDb
      .select(summary)
      .from(backup)
      .where(eq(backup.userId, user.id))
      .orderBy(desc(backup.createdAt));
    return { backups: rows };
  }

  /** Stores a `.backup` file for the user, then drops all but the newest few. */
  async upload(user: SessionUser, bytes: Uint8Array) {
    if (bytes.length > MAX_BACKUP_BYTES) throw new ApiError("TOO_LARGE", 413);

    let manifest;
    try {
      manifest = readManifest(bytes).manifest;
    } catch (error) {
      if (error instanceof BackupFormatError) throw new ApiError("INVALID_BACKUP", 400);
      throw error;
    }

    const createdAt = new Date();
    const [row] = await this.backupDb
      .insert(backup)
      .values({
        id: crypto.randomUUID(),
        userId: user.id,
        fileName: `stickere-${createdAt.toISOString().slice(0, 10)}${BACKUP_EXTENSION}`,
        size: bytes.length,
        packCount: manifest.packs.length,
        stickerCount: manifest.stickers.length,
        createdAt,
        data: Buffer.from(bytes),
      })
      .returning(summary);

    const all = await this.backupDb
      .select({ id: backup.id })
      .from(backup)
      .where(eq(backup.userId, user.id))
      .orderBy(desc(backup.createdAt));
    const stale = all.slice(KEEP).map((entry) => entry.id);
    if (stale.length) await this.backupDb.delete(backup).where(inArray(backup.id, stale));

    return { backup: row };
  }

  /** One of the user's `.backup` files. */
  async download(user: SessionUser, id: string) {
    const [row] = await this.backupDb
      .select({ data: backup.data, fileName: backup.fileName })
      .from(backup)
      .where(mine(id, user.id));
    if (!row) throw notFound();
    return { data: new Uint8Array(row.data), fileName: row.fileName };
  }

  async remove(user: SessionUser, id: string) {
    const removed = await this.backupDb.delete(backup).where(mine(id, user.id)).returning({ id: backup.id });
    if (!removed.length) throw notFound();
    return { ok: true };
  }
}
