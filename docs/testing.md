# Tests

```sh
npm test              # everything
npm run test:app      # app logic (jest-expo): PIN lockout, versions, sound rules, backup format, WhatsApp export,
                      # streaks, daily prompts, trophies, friends rules, shared pack sync
npm run test:server   # API routes against in-memory Postgres (PGlite) and the real ffmpeg: backups, sounds,
                      # friends, blocking, reports, shared packs, link pages
```

- Tests live next to the code in `__tests__` folders (`src/**/__tests__`, `server/__tests__`).
- Server tests fake only the signed-in session: `x-test-user` on a request is the user (see `server/__tests__/helpers.ts`).
- The API tests run the real Drizzle migrations from `drizzle/auth` and `drizzle/backup` on PGlite, so no database
  is needed. Push notifications are faked in the friends tests.
- `lucide-react-native` ships ES modules only; the app tests use a stub (`jest/lucide-react-native.js`).
- The `/api/sound` tests need `ffmpeg` and `ffprobe` on the PATH. Without them they are skipped, with a warning.
- The scripts run Jest under `node --experimental-vm-modules` because PGlite loads its WebAssembly with a dynamic import.
- Native code (sticker-kit Kotlin and Swift) is not covered: check WhatsApp export on a device.
