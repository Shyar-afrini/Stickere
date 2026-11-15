# 03 · Orphans, export and restore (P1/P2)

## Orphan sources
- Crash between `saveStickerImage` and the DB transaction (`mutations.ts:100-141`, `160-219`).
- Pack covers: `saveStickerImage` before `createPack`/`updatePack` (`pack-form.tsx:105-110`).
- Draft files without an index entry (drafts/01 #5).
- Cached edit PNGs and share cards (sticker-editor/01 #5, sharing/02).
- Tags rows with no stickers (tags-and-emoji/01).
- Suggestion-asset rows for photos deleted from the library (tiny; prune on load).

## Plan
1. `lib/maintenance.ts: runMaintenance()` once per launch (idle, after migrations): list `documents/stickers/`,
   delete files not referenced by `stickers.path` or `packs.cover_path` and older than 24 h; prune drafts;
   delete orphan tags; clear `Paths.cache` entries we created. Log counts to dev console only.
2. Missing files the other way: rows whose file is gone (restore from a partial backup). Show a placeholder
   with a "Remove broken sticker" action rather than a blank tile; `Image` `onError` → mark.
3. (Cloud backup is planned separately in [cloud-backup](../cloud-backup/); this offline export stays as the no-account safety net.) **Export / import** (user-facing safety net, currently none): "Export library" zips DB + `stickers/` via
   `expo-sharing`; "Import" restores it. Also the answer to "I lost my phone". Needs the file-system zip
   dependency decision (open question) and a version header.
4. **Uninstall/device change:** everything is local; say so in Settings footer until export ships.
5. Settings → "Storage" row: size used by stickers, drafts, cache with "Clear cache".

## Checks
Kill app during save, fill cache, restore on a fresh install, 10 000 files scan time (run off the UI thread).
