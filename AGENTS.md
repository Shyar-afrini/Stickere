This is a Turborepo monorepo (npm workspaces). The Expo/React Native app is `apps/mobile`, the API (NestJS on Node,
deployed on Railway) is `apps/backend`, and TypeScript both use is `packages/shared` (see README.md). In the app,
prioritize mobile-first patterns, performance, and cross-platform compatibility.

- Run Expo and EAS commands (`npx expo ...`, `npx eas-cli ...`) from `apps/mobile`. Run `npm install` from the root.
- Code the server and the app both need goes in `packages/shared`, as plain TypeScript with no React Native or
  Node imports. Server-only code (databases, secrets) stays in `apps/backend` and must never be imported by the app.
- From the root, `npm run typecheck`, `npm run lint` and `npm test` run every workspace through Turborepo.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `apps/mobile/package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `apps/mobile/src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`. API routes are not Expo Router routes: they are NestJS feature modules in `apps/backend/src/modules/<feature>/` (controller for the URLs, service for the logic, DTOs), see docs/server.md.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Icons

- Use **Lucide** (`lucide-react-native`) for every icon, and only Lucide. Never use SF Symbols (`expo-symbols`), `@expo/vector-icons` or other icon sets.
- In app UI render icons through the `Icon` component (`@/components/ui`), passing the Lucide component: `<Icon icon={Plus} />`. Components that take an icon (`Button`, `HeaderButton`, `EmptyState`, `Fab`) take a `LucideIcon` in an `icon` prop.
- The tab bar is a custom blurred pill (`apps/mobile/src/app/(pages)/_layout.tsx`), so tab icons are plain Lucide components passed to `Icon`.
