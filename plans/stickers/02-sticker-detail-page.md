# 02 · Sticker detail page (P1/P2)

## Issues
- `sticker.tsx:93` loads a sticker by id with no lock check. A sticker reached through a screen that stayed
  mounted while its pack relocked (see app-lock/01) stays visible. Also reachable by any future deep link.
- `sticker.tsx:126-130` copies `base64()` of the stored file as an image; for a GIF only the first frame is
  pasted on most platforms, and large images produce a big base64 string in JS memory. Tell the user ("Copied
  first frame") or hide Copy for animated stickers.
- `:130` `setTimeout(() => setCopied(false), 1500)` is never cleared on unmount.
- `:236-237` deletes, then `router.back()`; after `deleteSticker` the live query returns no row and the screen
  flashes a blank `Screen` (`:120`). Navigate first, delete on the next tick, or keep a "deleting" flag.
- The delete "tap again" armed state (`Action`, `:49`) never disarms; a tap minutes later deletes.
- `Action` buttons are 56pt circles inside 64pt wide pressables — OK — but the label font is `caption1` with no
  dynamic-type cap, and `confirmLabel` "Tap again" is wider than 64pt at larger text sizes.
- Pack name shows on the back of the stamp only; no way to jump to the pack, and no "Move to pack" action
  outside the full editor.
- Favorite flag exists in the schema (`isFavorite`, indexed) but nothing in the UI sets or reads it.

## Change
1. Gate with `inOpenPack()` semantics: if the sticker's pack is locked and not unlocked, `router.back()`.
2. Share one `useArmedAction(ms = 3000)` hook for all "tap again" controls (design-system/02).
3. Copy: block or label animated stickers; clear timers in an effect cleanup.
4. Delete: `router.back()` first, then `deleteSticker` in `InteractionManager.runAfterInteractions`.
5. Either ship favorites (heart action + filter on Packs/Map/Rewind) or drop the column in a migration —
   decide with the product owner (open question).

## Checks
Delete from detail; delete from a stacked route; copy GIF/PNG; largest text size; locked pack relock while
the page is open; light/dark.
