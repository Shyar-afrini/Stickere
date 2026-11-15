# 01 · Integrity and migrations (P0/P1)

## Issues
1. **Foreign keys are not enabled.** `db/index.ts` opens the DB and never runs `PRAGMA foreign_keys = ON`.
   `mutations.ts` header says it "relies on explicit deletes instead of cascades", which is why nothing broke
   so far, but `onDelete: set null/cascade` in the schema are dead, and an orphan `packId` insert succeeds
   (packs/01). Run `expoDb.execSync("PRAGMA foreign_keys = ON")` right after opening (verify the driver's
   default first). Then test every delete path.
2. **Migration 0004** renames `uri` → `path` without data transformation: stored absolute URIs from older
   builds would not resolve against `Paths.document + path`. If pre-0004 installs exist, add a data migration
   that strips the container prefix; otherwise state that none shipped.
3. **No schema-level constraints** beyond NOT NULL: `radius_meters > 0`, latitude −90..90, longitude
   −180..180, `width/height > 0`, `status` enum only in TS (SQLite stores any text). Add CHECK constraints in
   the next migration.
4. **Hot-path subqueries.** `usePacks` runs three correlated subqueries per pack (`use-packs.ts:20-25`) on every
   change; fine to ~1000 stickers, then add an index on `stickers(pack_id)` (exists via the composite) and
   consider denormalised `sticker_count`. Measure with 5 000 stickers.
5. **`useLiveQuery` refresh depends on `touchPack`**: any new sticker mutation that forgets `touchPack` leaves
   the Packs grid stale (documented in `mutations.ts:17-20`). Centralise in a `withPackTouch(tx, ids, fn)` helper
   and add a test.
6. **Transactions and files are not atomic**: `createSticker` copies the file first, then the transaction; a
   crash between leaves an orphan (see 03). `deleteSticker` deletes the file *after* commit (correct), but
   `updateSticker` deletes the old file after commit and ignores errors (OK).
7. **`reorderStickers`/`reorderPacks` trust the id list**; a stale list (item deleted meanwhile) updates
   nothing for it and leaves duplicate positions. Re-normalise positions to 0..n-1 inside the same
   transaction from the current DB order.
8. **Tags uniqueness is case-sensitive in SQLite for non-ASCII** (`normalizeTag` lowercases via JS
   `toLowerCase`, fine) but not locale-aware for Turkish `İ`; acceptable, note it.
9. Tests: there are none (no test script in `package.json`). Add Jest + `better-sqlite3`-backed Drizzle for
   `mutations.ts`, `filters.ts`, `rewind.ts`, `trip-clusters.ts`, `geo.ts`, `emoji.ts`, `tags.ts`.

## Change
FK pragma + delete-path tests; CHECK constraints migration; position normalisation; test harness.

## Checks
Delete pack with stickers + tags, move sticker between packs, delete while live queries mounted, upgrade from
each previous migration with seeded data.
