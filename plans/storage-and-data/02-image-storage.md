# 02 · Image storage (P1)

## Issues
- **Full-size copies.** `saveStickerImage` (`sticker-storage.ts:15-23`) copies whatever file it is given:
  an unedited 12–48 MP library photo (JPEG at quality 0.99, `pick-image.ts:43`) is stored as-is, plus the
  edited PNG at quality 100 for edited ones. A pack of 30 photos can exceed 200 MB, and every grid render
  decodes big bitmaps. Resize to the sticker maximum (e.g. longest side 1024–2048 px) and re-encode (WebP
  lossy/lossless or PNG for transparency) on save; keep `width/height` in sync with the stored file.
- **Extension from the source.** `source.extension` may be empty or `.heic`; a file with no extension saves as
  `…-abc` and `mimeType` is trusted from the picker. Derive extension from the final encoded format.
- **Thumbnails.** The grid, map markers and Nearby strip all load the full file. Generate a 256 px thumbnail
  at save time (`stickers/thumbs/<name>.webp`) and use it for lists; keep full image for detail/share.
- **Path safety.** `getStickerUri`/`deleteStickerImage` join `Paths.document` and a DB string. Paths are
  app-generated, but a corrupted row like `../x` would delete outside `stickers/`. Validate
  `path.startsWith("stickers/")` and no `..`.
- **Backups.** Files in `documents/` are included in iCloud/Android auto-backup; large media inflates the
  user's backup. Decide: exclude drafts (and thumbs) from backup (`NSURLIsExcludedFromBackupKey` /
  `android:fullBackupContent` rules) and keep stickers.
- **Disk-full handling.** `copy` failures surface as generic errors; map `ENOSPC` to "Your device is out of
  storage."
- **Concurrent names:** `Date.now()` + 8 random chars is fine.

## Change
`lib/sticker-storage.ts`: `processAndSave(uri)` returning `{ path, thumbPath, width, height, mimeType }`
(GIFs copied unchanged); migrate existing images lazily on first open of a sticker (background job with
progress, reversible by keeping originals until verified). Update schema with `thumb_path` (nullable).

## Checks
48 MP photo, transparent PNG, GIF, HEIC, disk nearly full, 500-sticker grid memory (Android low-RAM),
share still produces ≤ 100 KB WebP (native side already re-encodes).
