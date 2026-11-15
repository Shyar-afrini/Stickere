# 01 · Draft list integrity and cleanup (P1)

## Issues
1. **Stale list.** `drafts.tsx:25` uses `useState(listDrafts)`; coming back from `edit-image` after
   "Save as draft" does not refresh. Use `useFocusEffect` to reload.
2. **Broken image layers.** `mapUris` (`drafts.ts:48-58`) rewrites image-layer URIs to relative paths but does
   not copy the files. A layer that points at a sticker (`documents/stickers/…`) breaks once that sticker is
   deleted; a layer from the cache folder breaks when the OS clears it. Copy layer images into
   `drafts/<id>-layer-<n>` in `saveDraft`, like the base and original.
3. **No integrity check on open.** `getDraft` returns a draft whose files are gone; the editor then shows a
   blank canvas. Verify `File.exists` for original/base/layers; if the original is missing, offer "Delete
   draft" instead of opening.
4. **Non-atomic writes.** `writeAll` replaces the whole JSON each time; two saves racing (autosave + manual)
   are serialized only inside `edit-image` (`saving` promise). Concurrent `deleteDraft` from the list can
   still interleave. Move to a tiny `drafts` table (Drizzle) or serialize in `drafts.ts` with a module-level
   queue.
5. **Orphan files.** `deleteDraft` deletes by `startsWith(id-)`, but a crash after `keep()` and before
   `writeAll` leaves files with no index entry. Add `pruneDrafts()` at launch: delete files whose id is not in
   the index; delete drafts older than 60 days after a visible warning period.
6. **Unbounded growth.** See sticker-editor/01 (autosave for every session). Show total draft size in the
   list footer ("3 drafts · 18 MB") and add swipe/bulk delete.
7. **UI:** delete control is a bare 20px icon (`drafts.tsx:88-111`) with no `accessibilityRole`, under 44pt;
   armed state never disarms; the confirm label "Delete?" replaces the icon and shifts layout. Date uses
   `toLocaleString()`; use the same relative formatter as elsewhere (or `Intl.DateTimeFormat` with tokens).
8. Draft thumbnails use `draft.editor.baseUri ?? draft.originalUri` and ignore frame/outline/layers, so the
   thumbnail does not look like the draft.

## Change
Implement 1–3, 5, 7 first; 4 and 6 with the editor plan.

## Checks
Delete sticker used as a layer, clear app cache, kill app mid-save, 20 drafts scroll performance, dark mode
thumbnails on transparent PNGs, TalkBack/VoiceOver on delete.
