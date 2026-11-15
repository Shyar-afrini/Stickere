# 01 · Editor session, autosave and export (P1)

## Issues and edge cases
1. **Silent drafts for every session.** `edit-image.tsx:236-257` autosaves after the first change, 600 ms
   debounced, for new photos *and* for editing an existing sticker (`stickerId` param). Backing out with no
   "Save as draft" leaves a draft the user never asked for; the Drafts list grows and each draft copies the
   full original photo (`drafts.ts:82-92`). Decide: autosave only into a recovery slot that is cleared on
   leave, and promote it to a draft only on "Save as draft".
2. **Cut-out failure paths.** `runCutOut` (`:283`) shows the native message; on Android emulators and iOS
   <17 / simulators the message ("needs iOS 17 or later on a physical device") appears only after the tap.
   Query capability once (`isCutOutSupported()` in `sticker-kit`) and disable the toggle with a caption.
3. **`next()` silent exit.** `:342-346` returns without feedback when `makeImageSnapshot` is null (canvas not
   ready or out of memory). Show the same "Couldn't Save Edits" toast.
4. **Double tap Next / Save draft.** `saveAsDraft` and `next` set `processing` late (`:325`, `:347`); guard at
   the top with `if (processing) return`.
5. **Temp PNG accumulation.** `sticker-edit-<ts>.png` in `Paths.cache` (`:348`) is never removed after the
   sticker is saved or the sheet is cancelled. Delete it in `new-sticker` after `createSticker` succeeds and on
   sheet dismiss.
6. **Export size.** The edited PNG is encoded at quality 100 at canvas resolution, then `saveStickerImage`
   copies it verbatim; every unedited photo is also copied at full resolution (see storage-and-data/02).
7. **GIFs bypass the editor** (`add-sticker.ts:17`) — intended, but the Edit action on a GIF sticker
   (`sticker.tsx:214`) opens the single-frame canvas and would flatten the animation. Block Edit for animated
   stickers (route them to the details sheet only).
8. **Image layers** reference other stickers by file URI (`drafts.ts:52`); see drafts/01.
9. Undo/redo stacks are unbounded (`sticker-editor-store.ts:70`); cap at ~50 operations.
10. Reduced motion: the canvas gestures are not animated, but panel transitions should be verified with
    `ReduceMotion.System`.

## Change
Implement 1, 2, 3, 4, 5, 7, 9. Keep the store API; add `isCutOutSupported` to `modules/sticker-kit` (Swift:
iOS ≥ 17 and not simulator; Kotlin: ML Kit model present).

## Checks
Low-memory device, huge panorama photo, HEIC and PNG-with-alpha, airplane mode (ML Kit model bundled by the
plugin), rotate device, Android back during processing, undo past the cut-out toggle.
