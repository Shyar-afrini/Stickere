# Tests

```sh
npm test                                   # everything, through Turborepo (cached when nothing changed)
npm test --workspace=@stickere/mobile      # app logic (jest-expo): PIN lockout, versions, WhatsApp export, streaks,
                                           # daily prompts, trophies, shared pack sync
npm test --workspace=@stickere/shared      # shared rules: handles and invite codes, sound limits, backup format,
                                           # challenge weeks
npm test --workspace=@stickere/backend     # API routes against in-memory Postgres (PGlite) and the real ffmpeg:
                                           # backups, sounds, friends, blocking, reports, shared packs, link pages
```

- Tests live next to the code in `__tests__` folders (`apps/mobile/src/**/__tests__`, `packages/shared/src/**/__tests__`,
  `apps/backend/src/__tests__`). Each workspace has its own `jest.config`.
- API tests call the route modules in `apps/backend/src/routes` directly and fake only the signed-in session:
  `x-test-user` on a request is the user (see `apps/backend/src/__tests__/helpers.ts`).
- The API tests run the real Drizzle migrations from `apps/backend/drizzle/auth` and `apps/backend/drizzle/backup` on PGlite, so no database
  is needed. Push notifications are faked in the friends tests.
- `lucide-react-native` ships ES modules only; the app tests use a stub (`apps/mobile/jest/lucide-react-native.js`).
- The `/api/sound` tests need `ffmpeg` and `ffprobe` on the PATH. Without them they are skipped, with a warning.
- The backend's `npm test` runs Jest with `--experimental-vm-modules` because PGlite loads its WebAssembly with a dynamic import.
- Native code (sticker-kit Kotlin and Swift) is not covered: check WhatsApp export on a device.
