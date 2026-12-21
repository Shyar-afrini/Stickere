# Tests

```sh
npm test                                   # everything, through Turborepo (cached when nothing changed)
npm test --workspace=@stickere/mobile      # app logic (jest-expo): PIN lockout, versions, WhatsApp export, streaks,
                                           # daily prompts, trophies, shared pack sync
npm test --workspace=@stickere/shared      # shared rules: handles and invite codes, sound limits, backup format,
                                           # challenge weeks
npm test --workspace=@stickere/backend     # the Nest app against in-memory Postgres (PGlite) and the real ffmpeg:
                                           # backups, sounds, friends, blocking, reports, shared packs, link pages
```

- Tests live next to the code in `__tests__` folders (`apps/mobile/src/**/__tests__`, `packages/shared/src/**/__tests__`,
  `apps/backend/src/__tests__`). The app and shared code use Jest (each has its own `jest.config`); the backend uses
  Vitest (`apps/backend/vitest.config.ts`), because the NestJS packages are ES modules only.
- API tests start the real Nest app (every module, controller, guard and service) with `@nestjs/testing` on a free
  port and send it HTTP requests. Only the session (`AuthService`) and push notifications (`PushService`) are
  replaced: `x-test-user` on a request is the user (see `apps/backend/src/__tests__/helpers.ts`).
- The API tests run the real Drizzle migrations from `apps/backend/drizzle/auth` and `apps/backend/drizzle/backup` on PGlite, so no database
  is needed. Push notifications are faked in the friends tests.
- `lucide-react-native` ships ES modules only; the app tests use a stub (`apps/mobile/jest/lucide-react-native.js`).
- The `/api/sound` tests need `ffmpeg` and `ffprobe` on the PATH. Without them they are skipped, with a warning.
- Native code (sticker-kit Kotlin and Swift) is not covered: check WhatsApp export on a device.
