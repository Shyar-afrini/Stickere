# 01 · Integrating `@nexus/files` for cloud backup (P1)

Goal: a signed-in user can back up stickers and packs (images + metadata), restore them on a new phone, and delete the backup, with the images going through `@nexus/files` (encrypted, B2) and metadata through the backup service. Off by default, never blocks local use.

## 0. Gates (do not start the app work before these)
| # | Gate | Owner | Check |
|---|---|---|---|
| G1 | **Done:** `@nexus/files@0.3.0` is published on `https://npm.kakontechnology.com/` | package owner | `npm view @nexus/files version` = 0.3.0 |
| G2 | Publish `@authentik/auth@2.5.0` (personal organizations; the app is still on `2.3.0`, `Authentik/plans/authentik-auth/stickere-app/07-remaining-work.md` bumps the app to 2.4.0 first) and enable personal organizations for `stickere` in the hub dashboard | hub operator | after sign-in the session has an `activeOrganizationId` |
| G3 | `stickere-backup` service deployed: `FilesModule.forRoot` per section 3, `files migrate` run (0000 to 0002), B2 bucket + bucket-scoped key, `FILES_MASTER_KEYS` stored in two places | operator | upload a test image with curl, read it back, `GET /files/usage` works |
| G4 | Storage-and-data 02 (`processAndSave`, thumbnails) and the schema changes of section 2 | app | a 48 MP photo is stored at most 2048 px |

## 1. Versions and install
- App: `npm i @nexus/files@0.3.0` **exact pin** (new package: re-run the restore tests on every bump). Import only `@nexus/files/client` and `@nexus/files/native` (optionally `/react`). **Never** import the package root in the app: it pulls Nest, `sharp` and B2.
- Server libraries (`sharp`, Nest, AWS SDK, drizzle, postgres) are **optional peers** from 0.3.0, so the app install stays light: after `npm i @nexus/files@0.3.0` check `npm ls sharp` is empty. (Before 0.3.0 they were hard dependencies.)
- `.npmrc`/EAS registry auth: Authentik plan 07 item 11 (read-only token, EAS secret first).
- New env: `EXPO_PUBLIC_BACKUP_URL` (https outside dev, validated like `getAuthUrl()` in `src/lib/auth/config.ts`) and `EXPO_PUBLIC_FEATURE_BACKUP=1` (requires `EXPO_PUBLIC_FEATURE_ACCOUNTS=1`). Per-target URLs as in Authentik plan 07 item 15.

## 2. Data mapping
What is backed up: stickers (image + row), packs (cover + row), tags, favorites, places, story. **Not** backed up: drafts, caches, PIN and security settings, suggestion assets, app settings.

| Local | Cloud | Notes |
|---|---|---|
| `stickers.path` file | `@nexus/files` file, `parentType: "sticker"`, `parentId: <uuid>`, `role: "image"` | the server makes the 320 px WebP thumbnail |
| `packs.cover_path` file | `parentType: "pack"`, `parentId: <uuid>`, `role: "cover"` | |
| rows (JSON) | backup service Postgres, upserted by uuid, with a revision number | `@nexus/files` stores no metadata |

Local schema changes (one Drizzle migration, coordinate with storage-and-data/01):
1. `stickers` and `packs`: `uuid text not null unique` (generated with `expo-crypto` `randomUUID`, backfilled in the migration). The integer `id` is device-local and cannot be the cloud key (`stickers.ts:14`).
2. `sync_state` table (or kv-store keys): `lastPushedAt`, `filesCursor`, `metaRevision`, `lastUserId`.
3. Per row sync fields: `remote_file_id`, `remote_sha256`, `dirty` (bool), `sync_error` (nullable code). Local deletes need tombstones: `deleted_remote(uuid, kind)` rows the push drains.
4. Never store absolute paths remotely (same rule as `stickers.path`).

## 3. Contract with the backup service (what the app relies on)
`FilesModule.forRoot` settings the service must use (the app breaks or misbehaves otherwise):
- `allowedKinds: ["image"]`, `quota: (orgId) => ({ maxBytes, maxFiles })` (decision Q2), `validateParent` checking the sticker/pack row exists in the service database, `deduplicate` left on, `cacheMaxAgeSeconds` 300, `maxConcurrentUploads` / `maxInFlightUploadBytes` sized to the Railway instance, `purgeIntervalMs` on, `purgeRoute` off, `onOrganizationPurged` deleting the user's metadata rows.
- Permissions: `filesPermissions` imported in the service's `authentik.config.ts` and granted to the personal-organization default role (`files:organization:purge` goes to a service role only).
- Order matters: `validateParent` means the **metadata row must be pushed before its image** (section 4).
- Endpoints the app uses: `POST /files`, `GET /files` (bulk list), `GET /files/:id/content|thumbnail`, `GET /files/usage`, `DELETE /files/:id`, plus the service's own `PUT /backup/records`, `GET /backup/changes?since=`, `DELETE /backup`.
- The app never calls `DELETE /files/organization`.

## 4. App module `src/lib/backup/` (new)
```
config.ts          BACKUP_ENABLED, getBackupUrl()        (mirrors lib/auth/config.ts)
files-client.ts    createFilesClient({ baseUrl, credentials: "omit", getHeaders: authHeaders(...), getOrganizationId })
errors.ts          FILES_ERROR code -> user message + action; one place, exhaustive (like lib/auth/messages.ts)
queue.ts           persisted work queue (kv-store), one job at a time, resumable
push.ts            local -> cloud
restore.ts         cloud -> local (fresh install or "restore" action)
status.ts          store for the UI: idle | running | paused(reason) | error, counts, usage
```
`files-client.ts`: `getOrganizationId` reads the personal organization id from the session (F7 header, so it works even right after sign-in); `credentials: "omit"` because the app uses a token header, not cookies. Build the client lazily so a build with the flag off never touches it.

### Push (back up now)
For each dirty sticker/pack, in this order, one job each, persisted before it starts:
1. `PUT /backup/records` with the JSON row + uuid (idempotent upsert). Metadata first, because `validateParent` rejects images for unknown parents.
2. If the image changed (compare local content hash from `expo-crypto` with `remote_sha256`, or no `remote_file_id`): upload with `files.upload({ uri, name, type }, { parentType, parentId, role, retry: true, onProgress })`. Retries on network/5xx/429 are safe because identical bytes are deduplicated (`deduplicated: true`) and counted once against the quota.
3. Store `remote_file_id` and clear `dirty` **in one local transaction after the response**. A crash before that just repeats the upload (dedupe makes it a no-op).
4. When an edited image replaces an old one: upload the new file first, then `files.remove(oldFileId)`.
5. Local deletion: drain `deleted_remote`: `files.remove(fileId)` then the record delete; 404 means already gone, drop the tombstone.
Rules: Wi-Fi only by default (toggle in settings, `expo-network`), pause on `NETWORK_ERROR`, resume on connectivity; foreground first, background later via `expo-task-manager` (already installed) as a separate step.

### Restore
1. Require sign-in and an active organization; show what will be restored (counts from `GET /backup/changes?since=0`) and a confirm. Never merge silently over existing local data: if the local library is not empty, ask "merge" or "replace" (and keep the offline zip export from storage-and-data/03 as the safety net).
2. Rows: insert with the cloud uuids (inside one transaction per pack batch).
3. Files, in batches of at most 100 parents: `files.list({ parentType: "sticker", parentIds })` returns `id, sha256, size, deleted`; download each with `contentRequest(id)` (uri + auth headers) straight to `documents/stickers/<name>` using the file-system download API (verify the exact `expo-file-system` SDK 58 call; avoid `fetchContent().arrayBuffer()` for large animated files so memory stays flat). Check the byte size against `size` before accepting the file; on mismatch delete and retry once.
4. Show a progress count and keep the placeholder + "Remove broken sticker" tile from storage-and-data/03 for files that fail.
5. Incremental sync later: store `nextCursor` from `files.list({ updatedAfter })` in `sync_state`; it also reports deletions (`deleted: true`) made on another device. Re-reading the last page is safe, so never skip a cursor you did not persist.

### Display
Local file first. For remote-only images (rare, mid-restore) use `imageSource(files, fileId, "thumbnail")`; it carries `cacheKey: nexus-file:<id>:<variant>`, which `expo-image` uses as its disk cache key (set `cachePolicy="disk"`). The server also sends ETag + `Cache-Control: private, max-age=300`.

## 5. Errors (`errors.ts`)
All come from `FILES_ERROR` in `@nexus/files/client`; `withRetry`/`upload({ retry })` already retries only network/5xx/429.
| Code | Queue action | User message |
|---|---|---|
| `FILE_QUOTA_EXCEEDED` | stop the queue, keep jobs | "Cloud storage is full" + usage bar from `files.usage()` (`params.resource`: bytes or files) |
| `FILE_TOO_LARGE` | mark that sticker `sync_error`, continue | "This image is too large to back up" |
| `FILE_IMAGE_INVALID` / `FILE_CONTENT_MISMATCH` / `FILE_TYPE_UNSUPPORTED` | mark, continue | "This image can't be backed up" (list in Backup screen) |
| `FILE_IMAGE_TOO_LARGE` | mark, continue | "Too many pixels or frames" (animations over 300 frames) |
| `FILE_PARENT_NOT_FOUND` | re-push metadata once, then retry once | none (an ordering bug if it recurs) |
| `ORGANIZATION_REQUIRED` | refresh the session / personal organization, retry once | "Finishing account setup" |
| `FILE_UPLOAD_BUSY` (503) | already retried with backoff; if still failing pause 5 min | "Server busy, will retry" |
| `NETWORK_ERROR` | pause until `expo-network` reports online | "Waiting for connection" |
| HTTP 401/403 | stop, ask to sign in again | existing auth messages |
Add every code to the translation table and a test that fails when a new `FILES_ERROR` value has no entry.

## 6. UI (Settings → Backup; follow `docs/ui-approach.md`: iOS-style, Lucide icons, tokens, 44 pt targets)
- Row visible only when `BACKUP_ENABLED` and signed in; off by default; a one-screen explanation: what is uploaded, that the operator holds the encryption keys (privacy labels, decision in 08), that the offline export remains.
- Screen: toggle, "Back up now", last backup time, progress (`onProgress`), skipped items list, usage (`files.usage()`), Wi-Fi only, "Restore from backup", "Delete cloud backup" (confirm; calls `DELETE /backup`).
- Account deletion flow (existing): call `DELETE /backup` **first**, then delete the account; if it fails, tell the user the backup will be removed by the server when the account is deleted (the hub feed + `onOrganizationPurged`) and continue.
- Signing out keeps the backup and clears `sync_state`; signing in as a different user shows the "stickers from another account" prompt (Authentik 07 item 8) using `lastUserId`; never upload another user's data into this account without asking.
- States for every control: default, pressed, disabled, loading, success, error; reduced motion respected.

## 7. Tests
Unit (Jest): `errors.ts` exhaustiveness, queue persistence and resume, dirty/tombstone bookkeeping, restore batching, URL/config validation.
Integration (against a local `stickere-backup` with memory storage, then once against a real B2 test bucket): push then restore on a clean database round-trips file bytes (size and sha256).
Device matrix (iOS + Android, light/dark): 
- **animated WebP, 30 frames**: same frame count and transparency after restore (this is F1);
- 48 MP photo (after storage-and-data/02), transparent PNG, GIF over 300 frames (expect `FILE_IMAGE_TOO_LARGE` skip), HEIC;
- airplane mode mid-upload, kill the app mid-queue, resume; server restart mid-upload;
- quota full, then free space and resume; duplicate upload by double-tap (one cloud file);
- edit a sticker after backup; delete locally then sync; delete on device A then restore/sync on device B (tombstone via `deleted: true`);
- two devices, one account; session expiry mid-queue; account switch; account deletion with and without network;
- restore with a nearly full disk (map `ENOSPC`), 1 000 stickers (time and memory), restore interrupted halfway.
Also run the `04-edge-cases-and-qa.md` backup cases from the Authentik plans before shipping, and re-run everything on each `@nexus/files` bump.

## 8. Rollout
1. G1 to G4. 2. Land the schema migration + `src/lib/backup/` behind `EXPO_PUBLIC_FEATURE_BACKUP` (off). 3. Internal build against a staging service and a staging B2 bucket; run section 7. 4. Privacy labels and store forms updated (photos uploaded, operator can decrypt, deletion path). 5. Staged production rollout with the flag per EAS profile; rollback is the flag off in a new build (the cloud data stays and is purged on account deletion).

## Open questions
- Q2 Default quota per user (bytes and files) and what the app says at the limit; a paid tier?
- Q3 End-to-end encryption: decided "server-side envelope encryption" in 08; confirm before launch because it is hard to add later.
- Q4 Tags, trophies and settings: are they in the first backup or only stickers and packs?
- Q5 Wi-Fi only default on or off, and when to add background backup (`expo-task-manager` limits differ on iOS and Android).
- Q6 Merge versus replace on restore into a non-empty library: confirm the product rule.
