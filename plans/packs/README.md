# Packs

**Status:** shipped. Create/edit (sheet + page variants), reorder, lock, delete, export.

**Files:** `src/db/schema/packs.ts`, `src/db/mutations.ts` (createPack, updatePack, reorderPacks, deletePack,
setPackLocked), `src/hooks/use-packs.ts`, `src/components/pack-form.tsx`, `src/components/pack-card.tsx`,
`src/app/(pages)/(packs)/index.tsx`, `[id].tsx`, `new-pack.tsx`, `pack-page.tsx`.

**Works today:** locked packs hide their cover (`pack-card.tsx:104`); covers replaced or removed are deleted
from disk (`pack-form.tsx:112`); new packs append at `max(position)+1`.

Plans:
- [01-missing-pack-and-delete-semantics.md](01-missing-pack-and-delete-semantics.md)
- [02-pack-form.md](02-pack-form.md)
