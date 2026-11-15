# 01 · Suggestion flow (P1)

## Issues
1. **Dismiss is permanent and invisible.** Long-press hides a photo with no confirmation and the toast has no
   Undo (`suggestions.tsx:86-90`); there is no mutation to un-mark a `suggestionAssets` row and no "Hidden
   photos" screen. Long-press is also undiscoverable. Add: toast action "Undo" (`showToast` already supports
   an action, see `reminders.tsx:46`), `restoreAsset(assetId)` in `mutations.ts`, and a visible "Hide" control
   (context menu) on each tile.
2. **Skips the editor.** Every other path goes pick → `edit-image` → `new-sticker`; Ideas pushes straight to
   `new-sticker` (`suggestions.tsx:60`), so no cut-out/outline. Send through `edit-image` like `add-sticker.ts`.
3. **Hard-coded `mimeType: "image/jpeg"`** (`:66`): library photos can be HEIC/PNG; read the type from the
   asset (`asset.getMediaSubtypes`/filename extension) or let `toLocalFile` return it.
4. **Name** uses raw `locality ?? placeName` (`:67`); use `shortPlace(...)` like the rest of the app.
5. **`toLocalFile` for `ph://` URIs** (`photo-library.ts:153-158`): `new File("ph://…").copy` may not work on
   SDK 58; the catch blames iCloud for every failure. Verify on device; otherwise use
   `MediaLibrary.getAssetInfoAsync(...).localUri` or `ImageManipulator`.
6. **Only 300 newest photos** and `MAX_TRIPS = 6` (`photo-library.ts:8-9`); a user who shoots many photos per
   day sees only recent weeks and never older trips. Page the query (load more) and show how far back it looked.
7. **Cost on every focus.** `use-photo-suggestions.ts:57` reloads, reverse-geocodes each trip (6 network calls)
   and resolves URIs for up to 72 photos on every focus. Cache per asset-id set; reload only when the library
   changed (`MediaLibrary.addListener`) or on pull-to-refresh.
8. **No pull-to-refresh**, only focus reload; add `RefreshControl` styled like the app.
9. **Limited access (iOS):** the header "choose more photos" button appears; the empty state for limited
   access with zero geotagged photos says "No Trips Yet" without explaining that only selected photos are seen.
10. **Android 13+:** `READ_MEDIA_IMAGES` + `ACCESS_MEDIA_LOCATION` are both needed to read EXIF location; if
    the latter is denied every photo looks location-less. Request it explicitly and explain in the empty state.
11. Literal `paddingHorizontal: 20`, `borderRadius: 16`, `THUMB = 132` (tokenise, design-system/01).
12. Tiles have `accessibilityLabel` but no hint about long-press hide.

## Change
Implement 1–5, 7, 8, 10 first.

## Checks
iCloud-only photo, HEIC, 0 geotagged photos, limited access, deny ACCESS_MEDIA_LOCATION, dismiss + undo,
create sticker then return (photo disappears), large library (10k).
