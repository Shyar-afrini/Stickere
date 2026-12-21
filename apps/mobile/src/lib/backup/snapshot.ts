import { Directory, File, Paths } from "expo-file-system";

import { db } from "@/db";
import { packs, stickerTags, stickers, tags } from "@/db/schema";
import { compactLibrary, resetLibraryCompaction } from "@/lib/compact-library";
import { syncGeofences } from "@/lib/geofence";
import { hasPin } from "@/lib/security";
import { deleteStickerImage } from "@/lib/sticker-storage";

import {
  BACKUP_VERSION,
  MAX_BACKUP_BYTES,
  decodeBackup,
  encodeBackup,
  type BackupManifest,
} from "./format";

// Reads the whole library (rows and images) into a `.backup`, and puts one back. The format is in `format.ts`.
// Not backed up: drafts, the PIN and app settings (they belong to the device), and suggestion bookkeeping.

const ROWS_PER_INSERT = 50;

const imagePaths = () => {
  const paths = new Set<string>();
  for (const { path, soundPath } of db
    .select({ path: stickers.path, soundPath: stickers.soundPath })
    .from(stickers)
    .all()) {
    paths.add(path);
    // Sounds live next to the images and travel in the backup the same way.
    if (soundPath) paths.add(soundPath);
  }
  for (const { coverPath } of db
    .select({ coverPath: packs.coverPath })
    .from(packs)
    .all()) {
    if (coverPath) paths.add(coverPath);
  }
  return paths;
};

export class BackupTooLargeError extends Error {}

/** The library as the bytes of a `.backup` file. */
export async function createBackupFile() {
  // Backs up the shrunk images, not full-size originals left from before compaction.
  await compactLibrary();
  const files: { path: string; data: Uint8Array }[] = [];
  for (const path of imagePaths()) {
    const file = new File(Paths.document, path);
    // A row whose image is already gone is still backed up; it just has no file to carry.
    if (file.exists) files.push({ path, data: await file.bytes() });
  }

  const manifest: BackupManifest = {
    version: BACKUP_VERSION,
    createdAt: Date.now(),
    packs: db
      .select()
      .from(packs)
      .all()
      .map((row) => ({
        ...row,
        createdAt: row.createdAt.getTime(),
        updatedAt: row.updatedAt.getTime(),
      })),
    stickers: db
      .select()
      .from(stickers)
      .all()
      .map((row) => ({
        ...row,
        createdAt: row.createdAt.getTime(),
        updatedAt: row.updatedAt.getTime(),
      })),
    tags: db.select().from(tags).all(),
    stickerTags: db.select().from(stickerTags).all(),
    files: files.map(({ path, data }) => ({ path, size: data.length })),
  };

  const bytes = encodeBackup(
    manifest,
    files.map(({ data }) => data),
  );
  if (bytes.length > MAX_BACKUP_BYTES) throw new BackupTooLargeError();
  return bytes;
}

const chunks = <T>(rows: T[]) => {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += ROWS_PER_INSERT) {
    out.push(rows.slice(i, i + ROWS_PER_INSERT));
  }
  return out;
};

/** Replaces everything in the library with the contents of a `.backup`. Throws before changing anything if it is damaged. */
export async function restoreBackupFile(bytes: Uint8Array) {
  const { manifest, files } = decodeBackup(bytes);
  const previous = imagePaths();

  // Images first: if this fails the database is still the old one and nothing is lost.
  new Directory(Paths.document, "stickers").create({
    intermediates: true,
    idempotent: true,
  });
  for (const { path, data } of files) {
    const file = new File(Paths.document, path);
    if (!file.exists) file.create();
    file.write(data);
  }

  // A locked pack needs a PIN to open; without one on this device it comes back unlocked rather than unreachable.
  const keepLocks = hasPin();
  // Foreign keys are enforced: links to rows the backup doesn't have (left by older versions) are dropped.
  const packIds = new Set(manifest.packs.map((row) => row.id));
  const stickerIds = new Set(manifest.stickers.map((row) => row.id));
  const tagIds = new Set(manifest.tags.map((row) => row.id));
  db.transaction((tx) => {
    tx.delete(stickerTags).run();
    tx.delete(stickers).run();
    tx.delete(tags).run();
    tx.delete(packs).run();
    for (const rows of chunks(manifest.packs)) {
      tx.insert(packs)
        .values(
          rows.map((row) => ({
            ...row,
            isLocked: row.isLocked && keepLocks,
            createdAt: new Date(row.createdAt),
            updatedAt: new Date(row.updatedAt),
          })),
        )
        .run();
    }
    for (const rows of chunks(manifest.stickers)) {
      tx.insert(stickers)
        .values(
          rows.map((row) => ({
            ...row,
            packId:
              row.packId !== null && packIds.has(row.packId)
                ? row.packId
                : null,
            createdAt: new Date(row.createdAt),
            updatedAt: new Date(row.updatedAt),
          })),
        )
        .run();
    }
    for (const rows of chunks(manifest.tags))
      tx.insert(tags).values(rows).run();
    const links = manifest.stickerTags.filter(
      (row) => stickerIds.has(row.stickerId) && tagIds.has(row.tagId),
    );
    for (const rows of chunks(links)) {
      tx.insert(stickerTags).values(rows).run();
    }
  });

  // Images that belonged to the old library and are not in the backup are no longer referenced.
  const restored = new Set(files.map(({ path }) => path));
  for (const path of previous)
    if (!restored.has(path)) deleteStickerImage(path);

  void syncGeofences();
  // An older backup can bring full-size images back.
  resetLibraryCompaction();
  void compactLibrary();
  return { packs: manifest.packs.length, stickers: manifest.stickers.length };
}
