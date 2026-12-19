# Sign-in and backup server

The app's API routes (`src/app/api`) are the server: `/api/auth/*` (Better Auth: accounts, sessions, passwords)
and `/api/backup` (the signed-in user's `.backup` files). In development the Expo dev server runs them. In
production they run as one Node service on Railway, next to the two Postgres databases.

| Piece | What it is |
| --- | --- |
| `npm run server:build` | `expo export --platform web`: bundles the API routes into `dist/server` |
| `npm run server:migrate` | Applies `drizzle/auth` to the Auth database and `drizzle/backup` to the Backups database |
| `npm run server:start` | `node server/index.cjs`: serves `/api/*` on `PORT`, plus `/health` for Railway |
| `railway.json` | Tells Railway to build, migrate before each deploy, start, and health-check `/health` |

## Deploy on Railway

The **API** service already exists in the Stickerê project (production, europe-west4): 0.5 vCPU, 0.5 GB RAM,
serverless (sleeps when idle and wakes on the next request), domain `https://api-production-cc4feafe.up.railway.app`,
with the variables below set. It has no code yet, because the code is not on GitHub. Upload it from this folder:

```
npx @railway/cli login
npx @railway/cli link --project 3a2439f5-fe73-4ce8-a2ff-3e0d4009a8ff --environment production --service API
npx @railway/cli up --service API
```

`.railwayignore` keeps secrets, `node_modules` and native folders out of the upload. Run `up` again after each change.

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
