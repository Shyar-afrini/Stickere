import { desc, eq, inArray } from "drizzle-orm";

import { backup } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";
import {
  BACKUP_EXTENSION,
  BackupFormatError,
  MAX_BACKUP_BYTES,
  readManifest,
} from "@stickere/shared/backup/format";

// Every signed-in user can keep a few `.backup` files in the online database. Older ones are dropped on upload.
const KEEP = 5;

const summary = {
  id: backup.id,
  fileName: backup.fileName,
  size: backup.size,
  packCount: backup.packCount,
  stickerCount: backup.stickerCount,
  createdAt: backup.createdAt,
};

const unauthorized = () => Response.json({ error: "UNAUTHORIZED" }, { status: 401 });

/** The signed-in user's backups, newest first (no file data). */
export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const rows = await backupDb
    .select(summary)
    .from(backup)
    .where(eq(backup.userId, user.id))
    .orderBy(desc(backup.createdAt));
  return Response.json({ backups: rows });
}

/** Stores the request body (a `.backup` file) for the signed-in user. */
export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BACKUP_BYTES) {
    return Response.json({ error: "TOO_LARGE" }, { status: 413 });
  }
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_BACKUP_BYTES) {
    return Response.json({ error: "TOO_LARGE" }, { status: 413 });
  }

  let manifest;
  try {
    manifest = readManifest(bytes).manifest;
  } catch (error) {
    if (error instanceof BackupFormatError) {
      return Response.json({ error: "INVALID_BACKUP" }, { status: 400 });
    }
    throw error;
  }

  const createdAt = new Date();
  const [row] = await backupDb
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

  const all = await backupDb
    .select({ id: backup.id })
    .from(backup)
    .where(eq(backup.userId, user.id))
    .orderBy(desc(backup.createdAt));
  const stale = all.slice(KEEP).map((entry) => entry.id);
  if (stale.length) await backupDb.delete(backup).where(inArray(backup.id, stale));

  return Response.json({ backup: row }, { status: 201 });
}
