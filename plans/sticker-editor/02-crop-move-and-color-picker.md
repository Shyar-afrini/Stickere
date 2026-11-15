# 02 · Crop tab, movable photo, color picker and eyedropper

Status: planned (no code changed). Grounded in `src/lib/sticker-editor-store.ts`, `src/components/sticker-canvas.tsx`
(`baseRect`, `exportRect`, clip, loupe) and `src/app/(pages)/(packs)/edit-image.tsx` (`COLORS`, `FRAMES`, `TOOLS`).

## Requests
1. **Crop** added to the editor.
2. The **photo itself is movable** (pan, pinch-zoom, rotate).
3. **Color picker**: one extra circle at the end of the existing swatch row; the other swatches stay as they are.
4. **Eyedropper (drop pin)** to take a color from the user's image.
5. The **Frame tab is replaced by a Crop tab**. None / Rounded / Circle become **quick-action buttons** that crop to that shape.

## What exists today (why the change is not small)
- The photo has **no transform state**: `baseRect(side, state)` always fits it centered with `PADDING = 36`.
- `exportRect` derives the exported region from `frame` + `outline` (circle = inscribed square). Export is
  `canvasRef.makeImageSnapshot(exportRect(...))`.
- `frame` is applied as a rounded-rect clip around everything in the `Group` (`clip` memo in `sticker-canvas.tsx`);
  radius is 0.14 of the short side for "rounded", half the width for "circle".
- The whole canvas has **one PanResponder**: touch starts a stroke (paint/eraser) or hit-tests layers
  (`touchStart`) and otherwise does nothing. Free area touches are unused, so photo panning has room.
- Undo/redo covers `ops` only; `dirty` is `ops.length > 0 || frame !== "none"`; drafts persist `EditorState`.
- A magnifier loupe already exists for painting (`LOUPE_RADIUS 56`, `LOUPE_ZOOM 2`, `LOUPE_OFFSET 96`).

## 1. State model (`sticker-editor-store.ts`)
Add, all optional-with-defaults so old drafts load:
```ts
type Crop = {
  shape: "free" | "rounded" | "circle";   // quick-action target; "free" = plain rectangle
  rect: { x: number; y: number; w: number; h: number } | null; // canvas coords; null = whole photo (today's behaviour)
  ratio: number | null;                    // locked aspect (1 for circle, null = free)
};
type BaseTransform = { dx: number; dy: number; scale: number; rotation: number }; // relative to the fitted rect
```
- `EditorState` gains `crop: Crop` and `base: BaseTransform` (defaults: `{shape:"free", rect:null, ratio:null}` and
  `{0,0,1,0}`).
- **Draft migration** (`drafts.ts` / store `snapshot()` loader): `frame: "none"|"rounded"|"circle"` →
  `crop.shape` (`none→free`, others same, `rect:null`); keep reading `frame` for one release, never write it.
  `Tool` `"frame"` → `"crop"` (a saved draft with `tool:"frame"` opens with no tool selected).
- Dirty check becomes `ops.length > 0 || crop.shape !== "free" || crop.rect !== null || base is not identity`.
  Update `changed` in `edit-image.tsx` (~line 280) and the autosave dependency list (~line 269) with `crop`/`base`.

## 2. Movable photo
- New helper `baseTransformMatrix(side, state)` in `sticker-canvas.tsx`; the `SkiaImage` (and the outline
  `Silhouette` copy of it) is drawn inside a `Group transform` using it. `baseRect` stays the fitted rect (the
  anchor), so layer positions are unaffected.
- **Gesture arbitration** (the key risk). Photo gestures are only active when `tool === "crop"` (a "Move photo"
  mode is the default there), so paint/eraser/layer drag are untouched. Use Gesture Handler 3 `Pan` + `Pinch` +
  `Rotation` (simultaneous) on a wrapper, driving Reanimated shared values; commit to the store on gesture end
  (same pattern as `drag`/`commitDrag`). The existing PanResponder keeps handling the other tools; in crop mode
  `onStartShouldSetPanResponder` returns false so there is no double handling.
- Two-finger pinch/rotate is also allowed with the Cut Out and Sticker tools idle (`tool === null`) so the photo can
  be adjusted without entering crop. Decision: **crop-tab only** at first (simpler, no accidental moves), revisit
  after testing.
- Limits: scale 0.25×–8×; the photo may leave the frame but a hit-test guard keeps ≥ 20% of it visible so it cannot
  be lost; "Reset" restores the identity transform.
- Existing layers (text/emoji/stickers/strokes) are in canvas coordinates and **do not move with the photo**.
  Product question: move the photo only (recommended; layers are separate objects) vs. group-move. Plan assumes
  photo only and says so in the UI hint text ("Move the photo. Stickers stay put.").
- Undo/redo: add a `history` entry type `{kind:"base", before, after}` so photo moves and crop commits can be undone
  with the same buttons. Today `undo` pops `ops`; extend with a parallel list or promote `base`/`crop` changes into
  `ops` as non-drawing `Op`s (preferred: one stack keeps undo order correct). Cap the stack (see 01 for unbounded
  undo).

## 3. Crop tab (replaces Frame)
- `TOOLS`: replace `{ key:"frame", label:"Frame", icon: FrameIcon }` with `{ key:"crop", label:"Crop", icon: Crop }`
  (Lucide `Crop`; `Frame` icon import removed). Keep six tools so the 31.5% grid stays 3×2.
- Panel when `tool === "crop"` (the slot the frame pills use now, `edit-image.tsx` ~731):
  - **Quick shapes** (pill row, same look as today: None · Rounded · Circle; keep the labels users know, plus
    "Square"): tapping one **crops now** — sets `crop.shape`, resets `ratio` (circle/square = 1) and fits the largest
    centered crop `rect` of that ratio on the visible photo, animated with the shared spring preset. "None"
    clears the crop and restores the full photo.
  - Optional ratios row (1:1, 4:3, 3:4, 16:9) as a horizontal scroll of the same pills; "Free" unlocks handles.
  - Footer actions: **Reset**, **Done** (commits crop and returns to no tool).
- **Crop overlay**: dimmed scrim outside `rect` (use a theme scrim token, not a literal rgba), a 1.5 pt
  `systemBlue` border, rule-of-thirds guides while dragging, 4 corner handles + 4 edge hit zones (44 pt targets,
  drawn smaller), drag inside the rect = move the *photo* under the crop (Section 2) rather than the rect, so the
  frame stays predictable. Corner drag respects `ratio`; clamps to the canvas and min size 48 pt.
- **Shape rendering**: replace the `clip` memo with `shapeClip(rect, crop.shape)`; `rounded` radius = existing 0.14
  of the short side (reuse the constant, name it `ROUNDED_CORNER`), `circle` = ellipse of the square rect.
- **Export**: `exportRect` returns `crop.rect` (plus outline expansion when shape is `free` and `outline` is on,
  as today) instead of deriving from `frame`. The snapshot is already transparent outside the clip for circle and
  rounded; for `free` it is the rect. Round the rect to whole pixels before snapshot (avoid half-pixel seams).
- **Output resolution**: the canvas is `side` points, and a heavy zoom-in crop upsamples a small region; export at
  `pixelRatio` consistent with today but warn ("Low resolution") if the cropped source region has fewer than 256 px
  on its short side (compute from `base.scale` and `baseWidth`).

## 4. Color picker circle
- In `ColorRow` (`edit-image.tsx` ~116) append **one more 30 pt circle** after the swatches; do not change the
  existing nine. Its fill is a conic/rainbow gradient (Skia `SweepGradient` or an SVG gradient, built from the
  existing system colors, no new arbitrary hexes) with a `Pipette`-free plain look; when a custom color is active,
  the circle shows that color with the blue ring like the other swatches.
- Tapping opens a **bottom sheet** (the app's existing JS-stack sheet pattern, same detent behaviour as other
  sheets) containing:
  1. Saturation/brightness square + hue slider (Gesture Handler + Reanimated, worklet HSV math),
  2. Opacity slider **only** for paint/write (hidden where alpha is unsupported),
  3. Hex field (`#RRGGBB`, validated, paste-friendly) and a live preview chip,
  4. **Eyedropper button** (section 5) and a "Recent colors" row (last 8, persisted in `expo-sqlite` or
     `AsyncStorage`-like settings; dedupe; clear action).
- Applies to whichever target the row currently edits: `state.color` (paint) or the selected text layer
  (`store.updateSelected`), exactly like today's `onChange`. Cancel restores the previous color.
- Accessibility: every control labelled ("Hue", "Saturation and brightness", "Hex color"), VoiceOver/TalkBack
  adjustable sliders with value announcements, 44 pt targets, WCAG contrast for the hex field; reduced motion turns
  sheet and handle animations into fades.
- Tokens: sizes/spacing from `theme.ts`; no new colors. Haptic tick on selection end (Expo Haptics, same helper as
  other pickers).

## 5. Eyedropper (drop pin)
- Entry points: the picker sheet's pipette button and a long-press on the custom circle. The sheet **collapses**
  and the canvas enters `pick` mode (`state.pick = true`, transient, not persisted, not in drafts).
- UI: a **pin** (teardrop) with the target pixel under its tip, offset above the finger so it is not hidden; reuse
  the existing loupe (`LOUPE_*`) as a magnifier ring showing the pixels around the tip, with a center crosshair
  and live swatch + hex under it. Drag to move, lift to confirm, **Cancel** (X) and a hint in the header.
  A drop pin the user can nudge with arrow buttons (1 px) is optional polish for precision/accessibility.
- **Sampling**: `canvasRef.current.makeImageSnapshot()` once on entering pick mode (pin and loupe hidden during
  the snapshot), keep the `SkImage` and read the pixel via `readPixels(x*ratio, y*ratio, {width:1,height:1,
  colorType: RGBA_8888, alphaType: Unpremul})`; cache the snapshot so dragging is cheap. Convert to `#RRGGBB`.
  Sample **what is visible on the canvas** (photo + drawings), which is what "take colors from my image" means;
  option "photo only" (hide ops while snapshotting) is a later toggle.
- **Edge cases**: transparent pixel (cut-out background or erased) → ignore, keep last valid color, show "No color
  here" feedback (haptic error + label); checkerboard is a separate SVG layer so it is never sampled; averaging a
  3×3 neighborhood avoids picking single noisy pixels (setting: point/3×3, default 3×3); pins near the edge clamp
  inside the canvas; large photos are sampled from the downscaled canvas snapshot (acceptable accuracy); color-
  managed (P3) photos: sample in sRGB and say so in QA.
- On confirm: sets the active color, adds to Recent colors, restores the tool panel with the custom circle selected;
  VoiceOver announces the hex.

## 6. Interaction with other features
- **Cut-out** (`runCutOut`/`toggleCutOut`): cut-out replaces `baseUri`. Keep `base` and `crop.rect` when the pixel
  size is unchanged, reset them when the new image has a different aspect ratio (otherwise the crop points at
  empty space). Toggling back restores the original and its transform.
- **Outline** (`outline`, `outlineWidth`): today only applies when `frame === "none"`. Keep that rule for `free`,
  and also allow outline for non-rect shapes only if product wants it (outline of a circle crop = ring); default:
  disabled for rounded/circle exactly like today.
- **GIF bypass**: GIFs skip the editor; "Edit" on a GIF flattens the first frame (see 01), so crop applies to that
  still frame. Show a one-line notice.
- **Small canvases** (`side * 0.1` padding rule in `baseRect`): the crop rect must be clamped to the canvas so
  handles are never off-screen; the overlay uses safe margins.
- **Draft autosave** (600 ms debounce, `edit-image.tsx` ~236): add `crop`, `base` to the deps; gesture end only
  commits, so no writes mid-gesture.
- **Image layers** and `drafts.ts mapUris`: no change; `crop`/`base` contain no URIs.

## 7. Order of work
1. State + draft migration + `exportRect` using `crop` (no UI): existing Frame behavior reproduced via `shape`.
2. Replace Frame tab with Crop tab: quick shape buttons only (feature parity + new name/icon).
3. Photo move/zoom/rotate with undo.
4. Free/ratio crop overlay and handles.
5. Color picker sheet (HSV, hex, recents) and the extra circle.
6. Eyedropper with loupe and snapshot sampling.
7. QA pass below; update docs.

## 8. Risks
- Gesture conflicts between photo transform, crop handles and layer drags (mitigate by mode, not heuristics).
- Skia `makeImageSnapshot` cost on large canvases; snapshot once per pick session, never per move.
- Pixel-rounding artifacts on the crop edge (round to integers; verify circle edges on 2×/3× devices).
- Draft compatibility; keep the `frame` read path until after one release.

## 9. QA
- iOS + Android; light + dark; phone and tablet widths; reduced motion on; VoiceOver and TalkBack.
- Quick shapes: None/Rounded/Circle each produce the same output as the old Frame options for an untouched photo.
- Move/zoom/rotate then crop then export: saved PNG matches the preview exactly (compare pixels at the rect).
- Undo/redo through move, crop, color change; draft restore of an old (`frame`) draft and a new (`crop`) one.
- Eyedropper: opaque, transparent, edge, and bright/dark pixels; hex equals the pixel under the pin ±1.
- Custom color applied to text, paint, and selected layer; recents persist across launches.
- Touch targets ≥ 44 pt; all states (default, pressed, focused, disabled, loading, success, error) for the new
  buttons, handles and picker controls.

## Open questions
- Should stickers/text move with the photo, or stay put (plan: stay put)?
- Should rotating the photo be exposed now (plan: yes, with two-finger gesture) or only pan/zoom?
- Does outline apply to rounded/circle crops (plan: no, same as today)?
