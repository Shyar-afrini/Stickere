# Sign-in and backup server

The app's API routes (`src/app/api`) are the server: `/api/auth/*` (Better Auth: accounts, sessions, passwords)
and `/api/backup` (the signed-in user's `.backup` files). In development the Expo dev server runs them. In
production they run as one Node service on Railway, next to the two Postgres databases.

| Piece | What it is |
| --- | --- |
| `npm run server:build` | `expo export --platform web`: bundles the API routes into `dist/server` |
| `npm run server:migrate` | Applies `drizzle/auth` to the Auth database and `drizzle/backup` to the Backups database |
| `npm run server:start` | `node server/index.cjs`: serves `/api/*` on `PORT`, plus `/health` for Railway |
| `/api/sound` | Encodes a recording into a WhatsApp sticker sound (mono Ogg Opus, 32 kbps, under 10 s) with ffmpeg. Needs `RAILPACK_DEPLOY_APT_PACKAGES=ffmpeg` on the service (set) |
| `/api/profile`, `/api/friends`, `/api/friends/[id]` | Friends: a @handle and invite code per person, requests, accept, remove, block, unblock. Stored in the Auth database (`src/db/auth/social.ts`) |
| `/api/packs`, `/api/packs/[id]`, `/api/packs/[id]/stickers` | Shared packs: friends only by default, optionally anyone with the link, optionally open to friends' stickers. Stickers (image and sound bytes) live in the Backups database |
| `/api/reports`, `/api/push-token` | Reports for review (`report` table, status `open`), and the Expo push tokens friend notifications go to |
| `/p/<id>`, `/f/<code>` | The web pages a pack link or an invite link opens without the app: an "Open in Stickerê" button and the store buttons. A friends-only pack shows nothing of its contents here |
| `railway.json` | Tells Railway to build, migrate before each deploy, start, and health-check `/health` |

## Deploy on Railway

The **API** service already exists in the Stickerê project (production, europe-west4): 0.5 vCPU, 0.5 GB RAM,
serverless (sleeps when idle and wakes on the next request), domain `https://api-production-cc4feafe.up.railway.app`,
with the variables below set. It deploys from this GitHub repository and redeploys on every push to its branch
(`claude/project-thread-uhxe2r` until that PR merges; then switch the service to `main` in Railway settings).

Its variables (never in the app, never in git):
   - `AUTH_DATABASE_URL`: `${{Auth.DATABASE_URL}}`.
   - `BACKUP_DATABASE_URL`: `${{Backups.DATABASE_URL}}`.
   - `BETTER_AUTH_SECRET`: a random string. Changing it signs everyone out.
   - `BETTER_AUTH_URL`: `https://api-production-cc4feafe.up.railway.app`.

After the upload:

1. The server refuses to start if a variable is missing. The first request after it sleeps takes a few seconds.
2. Check `https://<domain>/health` answers `ok` and `https://<domain>/api/auth/ok` answers `{"ok":true}`.
3. In EAS, set `EXPO_PUBLIC_AUTH_URL` to the same https URL and `EXPO_PUBLIC_FEATURE_ACCOUNTS=1`, then build.

`drizzle-kit` (a dev dependency) runs the migrations. If Railway's image leaves dev dependencies out, run
`npm run server:migrate` once from a machine with both database URLs set instead, and remove `preDeployCommand`.

## Checked locally (2026-12-19)

Against two local Postgres databases: both migrations apply, `/health` and `/api/auth/ok` answer 200, sign-up
creates an account and sets the session cookie, `/api/backup` lists that account's backups and answers 401
without a session, and a file that is not a `.backup` is refused with 400.

## Friends and shared packs (phase 3)

- Migrations: `drizzle/auth/0003_social.sql` (profile, friendship, block, report, pushToken) and
  `drizzle/backup/0001_shared_packs.sql` (sharedPack, sharedSticker). The pre-deploy step applies both.
- Deleting an account removes its friends, blocks, reports and push tokens (foreign keys), and its shared packs and
  the stickers it added to friends' packs (the `beforeDelete` hook).
- Reports land in the `report` table with status `open`. Review them in the Auth database (Railway's data tab or
  Drizzle Gateway) and set `status` to `closed` when handled. Block the person or delete the pack as needed.
- Friend notifications go through Expo's push service. They need push credentials in EAS: an APNs key for iOS
  (`eas credentials`, iOS, Push Notifications) and an FCM V1 service account key for Android. Without them nothing
  breaks; phones just get no notifications.
- Links people send use the API domain (`https://api-production-cc4feafe.up.railway.app/p/<id>`). They open a web
  page that hands over to the app through `stickere://`. Universal links / App Links (opening the app straight from
  the https link) need a custom domain with `apple-app-site-association` and `assetlinks.json`; not set up yet.
