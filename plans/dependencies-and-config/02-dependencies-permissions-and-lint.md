# 02 · Dependencies, permissions and lint (P1/P2)

## Unused dependencies (no import found in `src/` or `modules/`)
**Correction:** `better-auth`, `@better-auth/expo`, `expo-web-browser`, `expo-linking`, `expo-constants` and
`expo-secure-store` are peers of `@authentik/auth/expo`, which is being integrated (see `~/Programing/Authentik/plans/authentik-auth/`).
**Keep them.** Safe to remove: `expo-glass-effect` (memory: the tab bar is a custom blur pill, not GlassView),
`expo-network`, `expo-device`.
`expo-linking` and `expo-constants` have no direct imports but are peers of `expo-router`; keep them.
`react-native-qrcode-svg` is used only by the share card (sharing/02). Remove with `npm uninstall`
(Expo: `npx expo install --fix` afterwards), rebuild dev client, run `npx expo-doctor`.

## Android permissions (`app.json`)
Declared but not needed by the code: `READ_MEDIA_VIDEO`, `READ_MEDIA_AUDIO`, `READ_EXTERNAL_STORAGE`,
`WRITE_EXTERNAL_STORAGE`, `FOREGROUND_SERVICE` (verify `expo-location` background needs only the location
type). Google Play restricts `READ_MEDIA_*` — an image-only app that requests video/audio risks a rejection
or a policy declaration. Keep `READ_MEDIA_IMAGES`, `READ_MEDIA_VISUAL_USER_SELECTED`,
`ACCESS_MEDIA_LOCATION`, location, notifications, biometrics, boot (for geofence restore). `USE_FINGERPRINT`
is deprecated; `USE_BIOMETRIC` suffices.
iOS: add `NSPhotoLibraryUsageDescription` text check for `expo-media-library` (photo ideas read the library;
only `expo-image-picker`'s text is configured above) and `NSLocationAlwaysAndWhenInUseUsageDescription` is
set by the plugin (good).

## Lint and types
- `src/hooks/use-color-scheme.web.ts:11`: `setHasHydrated(true)` inside `useEffect` fails
  `react-hooks/set-state-in-effect`. Replace with `useSyncExternalStore` (server snapshot `false`, client
  `true`) — the web build is not a product target, so either fix or delete the `.web` variants and
  `react-native-web`/`react-dom` dependencies if web is out of scope (decide; `sticker-share.ts:38` still
  mentions web).
- Add `lint`, `typecheck` and `test` to CI; AGENTS.md asks for lint + typecheck before completing tasks.
- `.npmrc` sets pnpm-style options (`node-linker`, `shamefully-hoist`, …) that npm warns about on every run;
  the repo uses `package-lock.json`. Pick one package manager and remove the other's config.

## Repo files
`graphify-out/` and `plans/_qa/` should be ignored if generated; `skills-lock.json` and `.agents/` are tooling —
confirm they belong in this repo.

## Checks
Fresh `npm ci`, `npx expo-doctor`, dev-client rebuild on both platforms, Play pre-launch report, App Store
privacy labels match the remaining permissions.
