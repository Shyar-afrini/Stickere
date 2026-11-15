# 03 · Accessibility and QA checklist (P1/P2)

WCAG 2.2 AA and `CLAUDE.md` "Final quality assurance".

## Known gaps
- `accessibilityLabel` appears in ~26 files; many `Pressable`s lack `accessibilityRole`
  (`drafts.tsx:88`), and icon-only `HeaderButton`s rely on a prop that must always be passed.
- Touch targets under 44 pt: draft delete icon (20 px), chip remove (`Chip onRemove`), pack-card long-press
  affordances, map markers' "+N" badge (not interactive, fine), `Action` labels at large text.
- Dynamic type: several fixed `width`/`height` boxes (`sticker.tsx` Action 64 pt wide, tab labels
  `adjustsFontSizeToFit`) — test at 200 %.
- Colour contrast: `tertiaryLabel` text (`sticker.tsx:161`, footnotes) on grouped backgrounds, `systemGray`
  inactive tab icons (`(pages)/_layout.tsx:117`); measure against 4.5:1 / 3:1 in both modes.
- Focus order and keyboard navigation (Android hardware keyboards / iPad): untested; sheets must trap focus.
- Reduce motion: tokens carry `ReduceMotion.System`, but the stamp flip, drawer, share-card fly-off and
  Skia canvas interactions should be checked; `pause()` waits in `share-sticker.tsx` ignore it.
- Screen readers: toasts (`toast-host.tsx`) should announce; lock-screen PIN dots need a spoken count.
- Right-to-left: Kurdish/Arabic names are plausible users (the app name is "Stickerê"); test RTL layout,
  mirrored chevrons, `textAlign`, and mixed-direction tags.

## QA matrix (run per UI plan before marking done)
| Axis | Values |
|---|---|
| Platform | iOS device, Android device (Pixel + a Samsung) |
| Theme | light, dark, auto-switch while a sheet is open |
| Size | 320 pt, 390 pt, 430 pt, tablet, landscape |
| Text | default, 200 %, bold text on |
| Motion | normal, reduce motion |
| Input | touch, VoiceOver/TalkBack, hardware keyboard |
| State | empty, 1 item, 500 items, offline, permissions denied |
Capture paired iOS/Android screenshots per screen into `plans/_qa/<feature>/` (not committed; add to
`.gitignore`) and note inconsistencies in the plan's PR.
