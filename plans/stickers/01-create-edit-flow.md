# 01 · Create / edit flow (P1)

## Issues and edge cases
1. **Resumed draft of a deleted sticker creates a new one.** `edit-image` carries `stickerId` in params and a
   draft stores those params; if the sticker is deleted, `new-sticker.tsx:71-79` finds no row, `editing` is
   false, and `createSticker` runs. Fix: when `params.stickerId` is set but the row is missing, show
   "This sticker was deleted" and offer "Save as new sticker" explicitly.
2. **"New Pack…" loses the choice.** `new-sticker.tsx:446-451` resets `chosenPackId`; cancelling the pack page
   leaves the user on whatever is first. Keep the previous choice and only switch when `createdPackId` appears.
   `dirty` (`:156`) ignores `createdPackId`, so the discard prompt misses a created-and-selected pack.
3. **Locked packs are selectable** in the Pack tab (`:433`). Saving into one jumps into a LockScreen
   (`:256-260`). Either hide locked packs from the picker, or show a lock accessory and unlock first.
4. **After editing a sticker from its page** `router.dismissAll()` + push `[id]` (`:256-260`) lands on the pack,
   not the sticker the user came from. For `editing`, `router.dismissTo("/(pages)/(packs)/sticker")` with the id.
5. **Zero packs:** `selectedPackId` is `undefined`, Save is disabled with no explanation. Show an inline
   "Create a pack first" row in the Pack tab (and auto-open pack creation for the first sticker).
6. **Hard-coded radius 100** (`:122`, `:131`) duplicates `DEFAULT_RADIUS_METERS` (`lib/location.ts:13`, not
   exported). Export it and import it.
7. **Name defaults** to the file name or "Sticker"; many identical names. Prefer `shortPlace(...)` when a
   location exists (as `suggestions.tsx` should, see photo-ideas/01).
8. **Double save:** `canSave` has `!saving`, but `router.dismissAll()` runs after `await`; a fast second tap on
   the tab-bar Save button (`useSheetAction`) between `setSaving(true)` and the next render is covered, but the
   keyboard "done" path is not wired — verify no second submit path exists.
9. **updateSticker moves a sticker to a new pack** but leaves `isFavorite` and other flags alone — fine —
   though `reorderStickers` positions in the old pack keep a gap (harmless; documented).
10. `updateSticker` writes the new file *then* the row; if the row write fails the new file is deleted (good),
    but a crash between the two leaks a file (see storage-and-data/03).

## Change
Implement 1–6 and 8 in `new-sticker.tsx`; export the constant; add a `packExists` check in
`createSticker`/`updateSticker` (packs/01).

## Checks
Edit → delete sticker from another path → resume draft; cancel "New Pack…"; locked pack in list; no packs;
GIF (skips editor); suggestion photo; both platforms, keyboard open on small screens.
