import { and, eq } from "drizzle-orm";
import { File, Paths } from "expo-file-system";
import Storage from "expo-sqlite/kv-store";

import { db } from "@/db";
import { packs, stickers } from "@/db/schema";
import { deleteStickerImage, saveStickerImage } from "@/lib/sticker-storage";

/**
 * Bumped when `compactImage` changes in a way worth redoing. Stickers saved before compaction existed (full-size
 * photos and PNGs) are shrunk once; a restore clears the mark, since a backup can bring the large files back.
 */
const DONE_KEY = "libraryCompacted";
const DONE_VERSION = "1";

let running: Promise<void> | undefined;

export const resetLibraryCompaction = () => Storage.removeItemSync(DONE_KEY);

/** Shrinks every stored sticker and pack cover that is not yet a compact WebP. Safe to call on every launch. */
export function compactLibrary() {
  if (Storage.getItemSync(DONE_KEY) === DONE_VERSION) return Promise.resolve();
  running ??= run().finally(() => {
    running = undefined;
  });
  return running;
}

const needsCompaction = (path: string) =>
  !/\.(webp|gif)$/i.test(path) && new File(Paths.document, path).exists;

async function run() {
  let failed = false;

  const stills = db
    .select({ id: stickers.id, path: stickers.path })
    .from(stickers)
    .where(eq(stickers.isAnimated, false))
    .all();
  for (const sticker of stills) {
    if (!needsCompaction(sticker.path)) continue;
    try {
      const saved = await saveStickerImage(
        new File(Paths.document, sticker.path).uri,
      );
      if (!saved.compacted) {
        deleteStickerImage(saved.path);
        continue;
      }
      // Only swap if the row still points at the file just read: the user may have edited it meanwhile.
      const changed = db
        .update(stickers)
        .set({ path: saved.path, ...saved.compacted })
        .where(
          and(eq(stickers.id, sticker.id), eq(stickers.path, sticker.path)),
        )
        .returning({ id: stickers.id })
        .all();
      if (changed.length) deleteStickerImage(sticker.path);
      else deleteStickerImage(saved.path);
    } catch {
      failed = true;
    }
  }

  const covers = db
    .select({ id: packs.id, coverPath: packs.coverPath })
    .from(packs)
    .all();
  for (const pack of covers) {
    if (!pack.coverPath || !needsCompaction(pack.coverPath)) continue;
    try {
      const saved = await saveStickerImage(
        new File(Paths.document, pack.coverPath).uri,
      );
      if (!saved.compacted) {
        deleteStickerImage(saved.path);
        continue;
      }
      const changed = db
        .update(packs)
        .set({ coverPath: saved.path })
        .where(and(eq(packs.id, pack.id), eq(packs.coverPath, pack.coverPath)))
        .returning({ id: packs.id })
        .all();
      deleteStickerImage(changed.length ? pack.coverPath : saved.path);
    } catch {
      failed = true;
    }
  }

  // Try again next launch if anything failed; files that can't be shrunk are left as they are.
  if (!failed) Storage.setItemSync(DONE_KEY, DONE_VERSION);
}
