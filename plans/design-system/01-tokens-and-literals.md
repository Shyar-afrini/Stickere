# 01 · Tokens and literals (P2)

`CLAUDE.md`: "Never introduce arbitrary colors, spacing or animation values."

## Colours outside the theme
| Where | Value | Action |
|---|---|---|
| `ui/drawer-sheet.tsx:135`, `(pages)/_layout.tsx:756` | `rgba(0,0,0,0.25)` | → `Colors.scrim` |
| `ui/discard-confirm.tsx:57` | `rgba(0,0,0,0.35)` | → same token |
| `rewind-story.tsx:135` | `rgba(0,0,0,0.5)` | → `scrimStrong` (full-screen story only) |
| `ui/toggle.tsx:80`, `ui/slider.tsx:75` | `#FFFFFF` knob | → `Colors.knob` (iOS knob is white in both modes) |
| `ui/drawer.tsx:70,155` | `#fff/#000` shade, shadow | → `shadow`/`overlay` tokens |
| `edit-image.tsx:66-67`, `sticker-editor-store.ts:84-89,166` | `#FFFFFF/#000000` | editor palette → `EditorColors` |
| `stamp.tsx:19-23`, `share-card.tsx:22-24,92,101,255-261` | paper/ink palettes | **keep** (artwork), but move to `constants/stamp-palette.ts` and document as the exception |
| `sticker-canvas.tsx:262,519,531,610` | black/white in Skia | token from the editor palette |
Four different scrim opacities (0.25 / 0.35 / 0.5 and the blur) → define two: `scrim` and `scrimStrong`.

## Spacing / radius / size literals (sample)
`marginHorizontal: 16`, `marginTop: 12`, `marginBottom: 20`, `height: 132` (`new-sticker.tsx:318-323`);
`paddingHorizontal: 18/20/24/36` (`map.tsx:229`, `suggestions.tsx:140`, `sticker.tsx:171-190`);
`borderRadius: 16/8` (`suggestions.tsx:167`, `drafts.tsx:79`); `width/height: 44` (`pack-form.tsx:173`,
leaderboard `:114`); `gap: 6`, `width: 64/56` (`sticker.tsx:62-68`); `THUMB = 132`, `CELL = 84`,
`PEEK_HEIGHT`, `OPEN_HEIGHT = 520`, `WIDTHS`, `PLACEMENT`.

## Plan
1. Add to `theme.ts`: `Colors.scrim`, `scrimStrong`, `knob`, `shadow`; `Size` tokens (`touch: 44`, `thumbSm: 44`,
   `thumb: 64`, `tile: 84`, `tileLg: 132`); extend `Spacing` only if a recurring value is missing (18, 20, 24,
   36 are all near existing steps — snap to the scale rather than add).
2. Replace literals file by file; keep a short allowlist in `design-system/allowlist.md` for deliberate artwork.
3. Add an ESLint rule (or a simple CI grep) that fails on `#[0-9a-f]{3,8}` and `rgba(` outside `constants/`
   and the allowlisted files.
4. Motion: constants like `SQUEEZE_*`, `LETTER_*`, `PICK_CLOSE_MS`, `OPEN_LOCK_MS`, `SHEET_HANDOFF`
   (`(pages)/_layout.tsx:197-217`) → `motion.ts`.

## Checks
Visual diff screenshots per screen in light/dark before and after; no change expected except unified scrims.
