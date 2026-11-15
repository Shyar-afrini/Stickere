# 01 · Missing pack and delete semantics (P0)

## Goal
A pack that no longer exists can never receive stickers, and "delete pack" means one documented thing.

## Today
- `[id].tsx:48` only handles the locked case. When `pack` is `undefined` and loading is done (deleted pack,
  stale deep link, bad `id` → `Number("x")` = `NaN`), the screen falls through to the empty state with an
  **Add Sticker** button (`[id].tsx:142-160`) → `createSticker({ packId })` inserts an orphan row.
- `src/db/index.ts` never runs `PRAGMA foreign_keys = ON`, so SQLite does not reject that orphan.
- `schema/stickers.ts:16` says "deleting a pack keeps its stickers" (`onDelete: set null`), but
  `mutations.ts:270 deletePack` deletes the stickers and their image files. The comment and the code disagree.
- `[id].tsx:116-118` calls `router.back()` then `deletePack`. With a resume route (`app/index.tsx`) the pack
  page can be the first screen above Packs; `back()` is fine there, but a cold deep link has no history.
- Delete confirm is a "tap again" menu row; it does not say how many stickers will be destroyed.

## Change
1. In `[id].tsx`: if `!pack` after loading, render `EmptyState` "Pack Not Found" with a "Back to Packs"
   action; never render Add Sticker or the actions menu.
2. Guard `createSticker` / `updateSticker`: throw `"This pack no longer exists."` when the target pack row is
   missing (inside the transaction, one `select` by id).
3. Decide delete semantics (recommended: **delete stickers with the pack**, since they are the pack's
   content). Fix the schema comment, keep `onDelete: "set null"` only as a safety net, and keep the explicit
   deletes in `deletePack`.
4. Delete confirm copy: `Delete "<name>" and its N stickers?` (use the Menu `confirm` label, which already
   swaps the row text). Use `router.canGoBack() ? back() : replace("/(pages)/(packs)")`.
5. Run `deletePack` file deletion after the transaction commits (already so); log, don't throw, on file errors.
6. Enable foreign keys at startup (see storage-and-data/01).

## Checks
Deep link to `/(pages)/(packs)/9999`; delete a pack from a resumed route; delete a pack with 0, 1, 30
stickers; delete while a share is in flight; both platforms.
