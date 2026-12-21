import {
  decodeBackup as decodeShared,
  type BackupManifest as SharedManifest,
} from "@stickere/shared/backup/format";

import type { Pack, Sticker, Tag } from "@/db/schema";

/** The `.backup` format (`@stickere/shared/backup/format`), with the rows typed as this app's SQLite tables. */
export {
  BACKUP_EXTENSION,
  BACKUP_VERSION,
  BackupFormatError,
  MAX_BACKUP_BYTES,
  encodeBackup,
} from "@stickere/shared/backup/format";

export type BackupManifest = SharedManifest<Pack, Sticker, Tag>;

export const decodeBackup = (bytes: Uint8Array) => decodeShared<BackupManifest>(bytes);
