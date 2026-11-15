# Storage and data

**Status:** shipped, gaps. Drizzle + expo-sqlite (9 migrations), images in `documents/stickers/`, drafts in
`documents/drafts/`, settings in `expo-sqlite/kv-store`, PIN in SecureStore.

**Files:** `src/db/**`, `drizzle/**`, `src/lib/sticker-storage.ts`, `drafts.ts`, `settings.ts`.

Plans:
- [01-integrity-and-migrations.md](01-integrity-and-migrations.md)
- [02-image-storage.md](02-image-storage.md)
- [03-orphans-backup-and-restore.md](03-orphans-backup-and-restore.md)
