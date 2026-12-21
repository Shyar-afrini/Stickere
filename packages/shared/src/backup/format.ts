/**
 * The `.backup` file: one self-contained binary the app builds and the server stores as-is.
 *
 *   "STICKERE-BACKUP" (15 bytes) | version (1 byte) | manifest length (4 bytes, big endian) | manifest (JSON, UTF-8)
 *   | every image listed in `manifest.files`, one after another, in that order
 *
 * Pure functions on bytes, no React Native or Node imports, so the app and the `/api/backup` routes share them.
 * The row types are the app's SQLite tables; the server never looks inside them, so they are type parameters here
 * and the app fills them in (`apps/mobile/src/lib/backup/format.ts`).
 */
export const BACKUP_EXTENSION = ".backup";
export const BACKUP_VERSION = 1;
/** Stops a runaway upload; the same limit is checked on the device and on the server. */
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;

const MAGIC = "STICKERE-BACKUP";
const HEADER_BYTES = MAGIC.length + 1 + 4;
// Only files the app itself saved: `stickers/<name>`. Anything else in a backup is refused, never written.
const SAFE_PATH = /^stickers\/[\w.-]+$/;

type Dates = "createdAt" | "updatedAt";
/** A table row with its dates as epoch milliseconds, so it survives JSON. */
export type Row<T> = Omit<T, Dates> & { createdAt: number; updatedAt: number };

type AnyRow = { id: number; [column: string]: unknown };

export type BackupManifest<Pack extends object = AnyRow, Sticker extends object = AnyRow, Tag extends object = AnyRow> = {
  version: number;
  createdAt: number;
  packs: Row<Pack>[];
  stickers: Row<Sticker>[];
  tags: Tag[];
  stickerTags: { stickerId: number; tagId: number }[];
  /** Image and sound files stored after the manifest, as paths relative to the documents folder. */
  files: { path: string; size: number }[];
};

export class BackupFormatError extends Error {}

const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};

export function encodeBackup(manifest: BackupManifest<object, object, object>, files: Uint8Array[]) {
  const json = new TextEncoder().encode(JSON.stringify(manifest));
  const header = new Uint8Array(HEADER_BYTES);
  header.set(new TextEncoder().encode(MAGIC), 0);
  header[MAGIC.length] = BACKUP_VERSION;
  new DataView(header.buffer).setUint32(MAGIC.length + 1, json.length);
  return concat([header, json, ...files]);
}

/**
 * Reads and checks the manifest only; cheap enough for the server to validate an upload. `M` is the manifest type
 * the caller expects: only its shape (arrays in the right places) is checked, not every row.
 */
export function readManifest<M extends BackupManifest<object, object, object> = BackupManifest>(bytes: Uint8Array) {
  if (bytes.length < HEADER_BYTES) throw new BackupFormatError("Too short");
  const magic = new TextDecoder().decode(bytes.subarray(0, MAGIC.length));
  if (magic !== MAGIC) throw new BackupFormatError("Not a backup file");
  if (bytes[MAGIC.length] !== BACKUP_VERSION) {
    throw new BackupFormatError("Unsupported backup version");
  }
  const length = new DataView(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength,
  ).getUint32(MAGIC.length + 1);
  const start = HEADER_BYTES;
  if (start + length > bytes.length) throw new BackupFormatError("Truncated");

  let manifest: M;
  try {
    manifest = JSON.parse(
      new TextDecoder().decode(bytes.subarray(start, start + length)),
    ) as M;
  } catch {
    throw new BackupFormatError("Damaged manifest");
  }
  if (
    typeof manifest !== "object" ||
    manifest === null ||
    !Array.isArray(manifest.packs) ||
    !Array.isArray(manifest.stickers) ||
    !Array.isArray(manifest.tags) ||
    !Array.isArray(manifest.stickerTags) ||
    !Array.isArray(manifest.files)
  ) {
    throw new BackupFormatError("Damaged manifest");
  }
  return { manifest, dataStart: start + length };
}

export function decodeBackup<M extends BackupManifest<object, object, object> = BackupManifest>(bytes: Uint8Array) {
  const { manifest, dataStart } = readManifest<M>(bytes);
  let offset = dataStart;
  const files = manifest.files.map(({ path, size }) => {
    if (!SAFE_PATH.test(path) || !Number.isInteger(size) || size < 0) {
      throw new BackupFormatError("Damaged file list");
    }
    const data = bytes.subarray(offset, offset + size);
    if (data.length !== size) throw new BackupFormatError("Truncated");
    offset += size;
    return { path, data };
  });
  return { manifest, files };
}
