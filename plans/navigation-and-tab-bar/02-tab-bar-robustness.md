# 02 · Tab bar robustness and size (P2)

## Issues
- `(pages)/_layout.tsx` is ~1070 lines holding the tab bar, add menu, pill label animation, sheet takeover
  and styles. Split into `components/tab-bar/{tab-bar,tab-button,add-menu,pill-label}.tsx` with the constants
  (`MENU_HEIGHT`, `SQUEEZE*`, `LETTER_*`) moved to `constants/motion.ts` — CLAUDE.md requires centralised
  timing values.
- Several doc comments sit above no code (`:194-196` three comments stacked before `OPEN_LOCK_MS`).
- **Add menu actions are a static list** (`:403-442`); "Sticker" and "Pack" are creation, the rest are pages.
  Group creation vs. navigation visually; the panel is a fixed `MENU_HEIGHT = 272` that will clip with 8+
  items or large text sizes. Derive height from item count and dynamic type.
- `openPage` uses a module-level `lastOpened` timestamp (`:198`): fine, but breaks in fast-refresh and tests;
  move into the navigation store.
- **Create button meaning changes by route** (`:446-453`): New Pack on Home, New Sticker elsewhere, including
  on Trophies/Inspiration where "New Sticker" adds to no pack and opens the editor with a pack chooser. State
  it in an accessibility label (`label: create.label`) — verify it is applied to the button.
- `inPack` relies on `segments[last] === "[id]"` and `useGlobalSearchParams().id` — `id` can be stale from a
  previous route; derive from the active route params only when the segment matches.
- Hidden on `edit-image`, `sticker`, `pack-page` via a hard-coded list (`:374`); use route options
  (`tabBarHidden`) so new routes don't need an edit here.
- **Accessibility:** tab buttons set role/state (good); the morphing pill's letters are individual
  `Animated.View`s — ensure the screen reader reads the label once (`accessible` on the container,
  `accessibilityLabel` = label, children `importantForAccessibility="no-hide-descendants"`).
- Reanimated `entering`/`exiting` default to system reduce-motion; the timing presets already pass
  `ReduceMotion.System`. Verify the letter-by-letter label and squeeze are skipped when Reduce Motion is on.
- `expo-blur` `BlurView` is imported directly in this file (`:66`) while `components/ui/blur.tsx` exists with an
  Android variant; use the shared `Blur`.
- Hit areas: tab buttons are `buttonWidth × 58`; fine. The round add button is `TAB_BAR_HEIGHT`; check ≥ 44.

## Change
Extract and tokenise; shared `Blur`; route-driven hidden flag; accessibility pass.

## Checks
Screen readers on both platforms, Reduce Motion, font scale 200 %, 320 pt wide, landscape tablets, sheet
open/close/handoff animations unchanged (record before/after).
