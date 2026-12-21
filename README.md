# Stickerê

Make stickers, keep them in packs, and share them with friends. A Turborepo monorepo with npm workspaces:

| Folder | Package | What it is |
| --- | --- | --- |
| `apps/mobile` | `@stickere/mobile` | The Expo app (iOS and Android): Expo Router screens in `src/app`, the on-device SQLite library, the `sticker-kit` native module. EAS builds it. |
| `apps/backend` | `@stickere/backend` | The API on Railway: NestJS on Node (Express). Accounts (Better Auth), backups, sounds, friends, shared packs, challenges, drops and the share-link pages. Two Postgres databases. See [docs/server.md](docs/server.md). |
| `packages/shared` | `@stickere/shared` | Plain TypeScript both use: sharing rules, challenge and drop types, sound limits, the `.backup` format, distance maths. Imported as `@stickere/shared/<path>` (for example `@stickere/shared/social/rules`), compiled by Metro and tsup, no build step. |

## Get started

```bash
npm install          # once, at the root: installs every workspace
```

Put the app's public settings in `apps/mobile/.env` and the server's secrets in `apps/backend/.env` (copy each
folder's `.env.example`). Then, from the root:

```bash
npm run dev          # the API on port 3000 and the Expo dev server, side by side
npm run dev:mobile   # only the Expo dev server (uses EXPO_PUBLIC_AUTH_URL, e.g. the Railway API)
npm run dev:backend  # only the API
```

With `EXPO_PUBLIC_AUTH_URL` empty, a development build talks to the API on the same computer as the Expo dev server
(port 3000).

| From the root | Runs in every workspace that has it |
| --- | --- |
| `npm run build` | Builds the API into `apps/backend/dist` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `expo lint` (app) |
| `npm test` | Jest (app logic, shared rules) and Vitest (the API against in-memory Postgres). See [docs/testing.md](docs/testing.md). |

Turborepo caches these, so a second run with nothing changed is instant. Run one workspace's script with
`npm run <script> --workspace=@stickere/mobile` (or `-w @stickere/backend`), or from inside its folder.

## The app

EAS and the Expo CLI run from `apps/mobile` (that is where `app.json` and `eas.json` are):

```bash
cd apps/mobile
npx expo start --dev-client
npx eas-cli@latest build --profile development --platform android   # or: npm run build:dev:android
```

Add native libraries with `npx expo install <package>` from `apps/mobile`. EAS uploads the whole repository and
installs it from the root lockfile; `.easignore` (at the root) keeps the generated `apps/mobile/ios` and
`apps/mobile/android` folders out.

## The API

```bash
npm run build --workspace=@stickere/backend     # tsup: apps/backend/dist/index.js
npm run migrate --workspace=@stickere/backend   # applies drizzle/auth and drizzle/backup
npm run start --workspace=@stickere/backend     # serves /api/*, /p, /f, /c and /health on PORT
```

Railway deploys it from the root with `railway.json`. Details in [docs/server.md](docs/server.md).
