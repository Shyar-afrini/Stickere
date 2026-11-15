# Navigation and tab bar

**Status:** shipped, gaps. Expo Router with a custom tab layout (`expo-router/ui`), a blurred pill + round add
button that morphs into a menu and into sheet actions (Save/Cancel/Close); sheets are transparent modals on a JS
stack so the bar stays visible.

**Files:** `src/app/_layout.tsx`, `src/app/(pages)/_layout.tsx` (~1070 lines), `(packs)/_layout.tsx`,
`src/hooks/use-sheet-open.ts`, `use-tab-bar-inset.ts`, `src/components/ui/route-sheet.tsx`.

Plans:
- [01-structure-and-startup.md](01-structure-and-startup.md)
- [02-tab-bar-robustness.md](02-tab-bar-robustness.md)
