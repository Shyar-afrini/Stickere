# The API (apps/backend)

The server is its own workspace, `apps/backend`: a [NestJS](https://nestjs.com) app on Node (Express), organised in
feature modules. It runs on Railway as one Node service, next to the two Postgres databases.

```
src/
  main.ts                 checks the environment, creates the app, listens on PORT
  app.module.ts           imports every module below
  app.setup.ts            shared by the server and the tests: raw body parser with per-route size limits, trust proxy
  common/                 ApiError, @CurrentUser/@Public/@NoSession, JsonBodyPipe, image upload checks, file answers
  database/               DatabaseModule (global): AUTH_DB and BACKUP_DB Drizzle providers, schema/ (auth, social, backup)
  modules/<feature>/      one Nest module each: <feature>.module.ts, .controller.ts, .service.ts, dto/
    auth                  Better Auth at /api/auth/* and the global SessionGuard (fills @CurrentUser, 401 when signed out)
    health  backup  sound  social  push  packs  challenges  drops  creators  links
```

- **Controllers** map URLs and status codes only (`@Get`, `@Post` with `@HttpCode`, `@Public()` for routes that also
  answer signed out). **Services** hold the logic and the Drizzle queries, with the databases injected
  (`@Inject(BACKUP_DB)`). Services that other modules need are exported (`FriendsGraphService` from `social`,
  `PacksService` from `packs`, `CreatorsService` from `creators`, `PushService` from `push`).
- Errors are thrown as `ApiError("CODE", status)`, which Nest sends as `{ "error": "CODE" }`, as the app expects.
- Bodies arrive as raw bytes (Nest's JSON parser is off): `.backup` files and sounds are binary, JSON bodies go
  through `JsonBodyPipe` into the DTO types, and every field is checked in the service. A body over its route's limit
  gets 413 `TOO_LARGE` before it is read (`app.setup.ts`).
- To add a route: add a method to the feature's controller and the logic to its service. A new feature gets its own
  folder in `src/modules`, and its module goes into `app.module.ts`.

| Piece | What it is |
| --- | --- |
| `npm run dev` (in `apps/backend`, or `npm run dev:backend` at the root) | tsup in watch mode: rebuilds and restarts `dist/index.js` on changes, with `apps/backend/.env` |
| `npm run build` | tsup (SWC for the Nest decorators) bundles `src/main.ts` and `@stickere/shared` into `dist/index.js` |
| `npm run migrate` | `scripts/migrate.cjs`: applies `drizzle/auth` to the Auth database and `drizzle/backup` to the Backups database |
| `npm run start` | `node dist/index.js`: serves `/api/*` and the link pages on `PORT`, plus `/health` for Railway |
| `npm run db:auth:generate`, `npm run db:backup:generate` | New migrations after a change to `src/database/schema` |
| `/api/sound` | Encodes a recording into a WhatsApp sticker sound (mono Ogg Opus, 32 kbps, under 10 s) with ffmpeg. Needs `RAILPACK_DEPLOY_APT_PACKAGES=ffmpeg` on the service (set) |
| `/api/profile`, `/api/friends`, `/api/friends/:id` | Friends: a @handle and invite code per person, requests, accept, remove, block, unblock. Stored in the Auth database (`apps/backend/src/database/schema/social.ts`) |
| `/api/packs`, `/api/packs/:id`, `/api/packs/:id/stickers` | Shared packs: friends only by default, optionally anyone with the link, optionally open to friends' stickers. Stickers (image and sound bytes) live in the Backups database |
| `/api/reports`, `/api/push-token` | Reports for review (`report` table, status `open`), and the Expo push tokens friend notifications go to |
| `/api/challenges`, `/api/challenges/entries/...` | Weekly challenges: the ISO week's theme, one entry per person a week (friends see it; "Show to Everyone" adds it to the public view), one vote per person, last week's winner |
| `/api/creators/:handle`, `/api/discover`, `/api/packs/:id/saves` | Creator pages (private to friends until the person makes theirs public), Discover (listed public packs of public creators, most saved first) and save counts |
| `/api/drops`, `/api/drops/:id/...` | Stickers left on the map for friends; collected within 150 m, gone after 30 days |
| `/p/<id>`, `/f/<code>`, `/c/<handle>` | The web pages a pack link or an invite link opens without the app: an "Open in Stickerê" button and the store buttons. A friends-only pack (or a private creator) shows nothing here |
| `railway.json` (repository root) | Tells Railway to build, migrate before each deploy, start, and health-check `/health` |

## Deploy on Railway

The **API** service already exists in the Stickerê project (production, europe-west4): 0.5 vCPU, 0.5 GB RAM,
serverless (sleeps when idle and wakes on the next request), domain `https://api-production-cc4feafe.up.railway.app`,
with the variables below set. It deploys `main` from this GitHub repository.

It builds from the **repository root** (Root Directory empty or `/`), because the workspaces share the root
`package-lock.json`. `railway.json` at the root sets everything else, so the service needs no custom commands:

- Build: `npx turbo run build --filter=@stickere/backend` (after Railpack's `npm ci` at the root).
- Pre-deploy: `npm run migrate --workspace=@stickere/backend`.
- Start: `node apps/backend/dist/index.js`.
- Watch paths: only changes under `apps/backend`, `packages/shared` and the root config files redeploy. A commit that
  only touches the app does not.

If build, pre-deploy or start commands were typed into the service's Settings by hand, clear them: `railway.json`
should be the only place they are set. `RAILPACK_DEPLOY_APT_PACKAGES=ffmpeg` stays as it is.

Its variables (never in the app, never in git):
   - `AUTH_DATABASE_URL`: `${{Auth.DATABASE_URL}}`.
   - `BACKUP_DATABASE_URL`: `${{Backups.DATABASE_URL}}`.
   - `BETTER_AUTH_SECRET`: a random string. Changing it signs everyone out.
   - `BETTER_AUTH_URL`: `https://api-production-cc4feafe.up.railway.app`.

After the upload:

1. The server refuses to start if a variable is missing. The first request after it sleeps takes a few seconds.
2. Check `https://<domain>/health` answers `ok` and `https://<domain>/api/auth/ok` answers `{"ok":true}`.
3. In EAS (`apps/mobile/eas.json`), `EXPO_PUBLIC_AUTH_URL` is the same https URL and `EXPO_PUBLIC_FEATURE_ACCOUNTS=1`.

`drizzle-kit` (a dev dependency) runs the migrations. If Railway's image leaves dev dependencies out, run
`npm run migrate` in `apps/backend` once from a machine with both database URLs set instead, and remove `preDeployCommand`.

## Checked locally

2026-12-19, against two local Postgres databases: both migrations apply, `/health` and `/api/auth/ok` answer 200,
sign-up creates an account and sets the session cookie, `/api/backup` lists that account's backups and answers 401
without a session, and a file that is not a `.backup` is refused with 400.

2026-12-21, on NestJS: the same migrations, `/health`, `/api/auth/ok`, sign-up and sign-in (session cookie set),
`/api/backup` (list, and a non-backup upload refused with 400), `/api/profile` (read and update), `/api/challenges`,
`/api/discover`, a link page, `/api/sound` (a WAV upload comes back as Ogg Opus with its duration), 404 for unknown
paths and methods, and a clean exit on SIGTERM, from the built `dist/index.js`.

## Friends and shared packs (phase 3)

- Migrations: `apps/backend/drizzle/auth/0003_social.sql` (profile, friendship, block, report, pushToken) and
  `apps/backend/drizzle/backup/0001_shared_packs.sql` (sharedPack, sharedSticker). The pre-deploy step applies both.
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

## Growth (phase 4)

- Migrations: `apps/backend/drizzle/auth/0004_growth.sql` (profile `isPublic`, `bio`, `invitedBy`; report kind `entry`) and
  `apps/backend/drizzle/backup/0002_growth.sql` (challengeEntry, challengeVote, packSave, stickerDrop, dropCollect; sharedPack
  `listed`, `hidden`, `saveCount`). The pre-deploy step applies both.
- Everything public is opt-in: creator pages start private, Discover needs both a public profile and "Show in
  Discover" on a public pack, and challenge entries are friends-only unless "Show to Everyone" is on. Drops are
  friends-only, always.
- Auto-hide: reports from 3 different people hide a shared pack or a challenge entry from everyone but its owner
  (`hidden = true`). To restore one after review, set `hidden` back to `false` in the Backups database and close its
  reports (`status = 'closed'`) in the Auth database.
- Invite rewards count accounts under 7 days old that add a friend with that friend's invite code (`profile.invitedBy`).
  1 join unlocks the Heart frame, 3 the Star frame. The app keeps the count on the phone so the frames work offline.
- Challenge themes rotate weekly from `CHALLENGE_THEMES` in `packages/shared/src/social/growth.ts` (weeks run Monday to Sunday
  in UTC). There is no scheduled job: last week's winner is worked out when someone opens the challenge.
- Deleting an account also removes its entries, votes (recounting the entries they were on), saves, drops and
  collections.
