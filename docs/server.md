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

1. In the Railway project that holds the **Auth** and **Backups** Postgres services, add a service from this
   GitHub repository. Railway reads `railway.json`.
2. Set its variables (never in the app, never in git):
   - `AUTH_DATABASE_URL`: a reference to the Auth database's `DATABASE_URL`.
   - `BACKUP_DATABASE_URL`: a reference to the Backups database's `DATABASE_URL`.
   - `BETTER_AUTH_SECRET`: a new random string, `openssl rand -base64 32`.
   - `BETTER_AUTH_URL`: the service's public https URL, for example `https://stickere-api.up.railway.app`.
3. Generate a public domain for the service and deploy. The server refuses to start if a variable is missing.
4. Check `https://<domain>/health` answers `ok` and `https://<domain>/api/auth/ok` answers `{"ok":true}`.
5. In EAS, set `EXPO_PUBLIC_AUTH_URL` to the same https URL and `EXPO_PUBLIC_FEATURE_ACCOUNTS=1`, then build.

`drizzle-kit` (a dev dependency) runs the migrations. If Railway's image leaves dev dependencies out, run
`npm run server:migrate` once from a machine with both database URLs set instead, and remove `preDeployCommand`.

## Checked locally (2026-12-19)

Against two local Postgres databases: both migrations apply, `/health` and `/api/auth/ok` answer 200, sign-up
creates an account and sets the session cookie, `/api/backup` lists that account's backups and answers 401
without a session, and a file that is not a `.backup` is refused with 400.
