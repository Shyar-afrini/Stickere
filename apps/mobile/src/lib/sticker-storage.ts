import { Directory, File, Paths } from "expo-file-system";

import { compactImage } from "@/lib/sticker-image";

// Stickers live in the document directory, which the OS never clears (unlike
// the cache directory that image pickers hand out). The database only stores
// the path relative to the document directory, because the absolute URI can
// change when the app container moves between updates or restores.
const STICKERS_DIR = "stickers";

const stickersDirectory = () => new Directory(Paths.document, STICKERS_DIR);

export type SavedImage = {
  /** Relative path to save in `stickers.path` (or `packs.coverPath`). */
  path: string;
  /** Set when the image was re-encoded: its new type and size replace the picked ones. */
  compacted?: { mimeType: "image/webp"; width: number; height: number };
};

const newName = (extension: string) =>
  `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${extension}`;

/**
 * Stores a picked, captured or edited image permanently. Stills are shrunk to a WebP of at most
 * `STICKER_MAX_SIDE` px (see `compactImage`), which keeps the library and its backups small; GIFs and
 * anything that can't be shrunk are copied as they are.
 */
export async function saveStickerImage(sourceUri: string): Promise<SavedImage> {
  const source = new File(sourceUri);
  stickersDirectory().create({ intermediates: true, idempotent: true });

  const compact = await compactImage(source).catch(() => null);
  if (compact) {
    const name = newName(".webp");
    const file = new File(stickersDirectory(), name);
    file.create({ overwrite: true });
    file.write(compact.bytes);
    return {
      path: `${STICKERS_DIR}/${name}`,
      compacted: {
        mimeType: "image/webp",
        width: compact.width,
        height: compact.height,
      },
    };
  }

  const name = newName(source.extension);
  await source.copy(new File(stickersDirectory(), name));
  return { path: `${STICKERS_DIR}/${name}` };
}

/** Resolves a stored relative path to a URI that can be passed to `<Image>`. */
export function getStickerUri(path: string): string {
  return new File(Paths.document, path).uri;
}

/** Deletes the stored image; does nothing if the file is already gone. */
export function deleteStickerImage(path: string): void {
  const file = new File(Paths.document, path);
  if (file.exists) file.delete();
}
