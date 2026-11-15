# 02 · Shared patterns (P2)

## Three "tap again to confirm" implementations
- `ui/menu.tsx:110` (`confirm` label on a menu row),
- `sticker.tsx:49-61` (`Action` armed state),
- `drafts.tsx:26,94-103` (inline armed id).
None auto-disarms, none announces the state to screen readers, and the copy differs ("Tap again to delete",
"Tap again", "Delete?").

**Plan:** `hooks/use-armed.ts` → `{ armed, arm, reset }` with a 3 s auto-disarm, success/warning haptic, and an
`accessibilityLiveRegion` / `AccessibilityInfo.announceForAccessibility("Tap again to delete")`. One copy
helper. Consider an iOS-style confirmation dialog (`showAlert`/`DialogHost`, already in `docs/ui-approach.md`)
for destructive pack/sticker deletes, since the double-tap pattern is invisible to new users and risky for
motor-impaired users.

## Two image pickers
`pick-image.ts` vs `pack-form.tsx:75` (packs/02). One `lib/pick-image.ts` with named presets.

## Two blur imports
`ui/blur.tsx` + `blur.android.tsx` vs direct `expo-blur` in `(pages)/_layout.tsx:66` (navigation/02).

## Loading indicators
`LoadingScreen` (full), `LoadingOverlayHost` (new, uncommitted), `Spinner`, button `loading`, header-button
`loading`. Document when each applies (full-screen only for share/long operations; inline otherwise). Verify
every `loading` state has a reduced-motion path (`spinner.tsx` references it).

## States required by CLAUDE.md
Default / Pressed / Focused / Disabled / Loading / Success / Error for every interactive component. Audit
table to fill during implementation (`Pressable`, `Button`, `Chip`, `Toggle`, `Slider`, `TextField`,
`ListRow`, `HeaderButton`, `Menu` rows, `TabStrip`, `PinPad` keys): **Focused** (keyboard/switch-control focus
ring) and **Error** (e.g. `TextField` invalid state) are the likely gaps.

## Empty / error / loading screens
`EmptyState` is used well. Pages that `return null` while loading (`index.tsx:40`, `[id].tsx:44`) flash blank
for a frame; use a skeleton or the existing `Screen` background to avoid white flashes in dark mode.

## Timestamps and schema consistency
`suggestion_assets.created_at` uses `timestamp_ms`, every other table `timestamp` (seconds)
(`suggestion-assets.ts:10`). Harmless but inconsistent; fix when the next migration touches the table.
