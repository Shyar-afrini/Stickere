# Sticker editor (canvas + cut-out)

**Status:** shipped. Skia canvas, background cut-out (iOS Vision / Android ML Kit), text/emoji/image layers,
frames, outline, undo/redo, draft autosave.

**Files:** `src/app/(pages)/(packs)/edit-image.tsx` (806 lines), `src/components/sticker-canvas.tsx`,
`src/lib/sticker-editor-store.ts`, `modules/sticker-kit/**`, `plugins/with-mlkit-models.js`.

Plans:
- [01-session-and-export.md](01-session-and-export.md)
- [02-crop-move-and-color-picker.md](02-crop-move-and-color-picker.md): Crop tab replaces Frame (quick shapes), movable photo, color picker circle, eyedropper
