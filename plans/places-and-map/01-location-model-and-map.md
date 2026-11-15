# 01 · Location model and map (P1/P2)

## Issues
1. **Radius constants disagree.** Default 100 m (`location.ts:13`), trips 500 m (`photo-library.ts:140`),
   nearby minimum 300 m (`nearby.ts:12`), geofence clamp 100–1000 m (`geofence.ts:18-19`). Users cannot see or
   edit the radius, so "applies within N m" is invisible. Decide the model (one default, per-sticker
   override) and put the constants in one `lib/place-radius.ts`.
2. **Spot grouping by rounding.** `toFixed(3)` cells (`map.tsx:52`, `geofence.ts:110`) split two stickers 5 m
   apart when they straddle a cell edge and merge ones ~110 m apart at the equator; cell width also shrinks
   toward the poles. Use the same shared function for map and geofences and cluster by distance
   (`distanceMeters ≤ radius`) rather than by rounding.
3. **Map frozen markers.** `tracksViewChanges` turns off after a fixed 1.5 s (`map.tsx:138`); stamp images that
   load slower stay blank forever on Android. Flip tracking off on each marker's `Image` `onLoad`.
4. **Initial region** (`map.tsx:154`) uses min delta 0.01 and ignores antipodal/dateline spreads; spots near
   ±180° produce a world-sized box. Clamp and handle longitude wrap.
5. **No "my location" or empty-permission state.** The map works without permission (good) but offers no way
   to centre on the user.
6. **Place tab for edits:** switching the toggle off then on fetches the *current* GPS rather than the saved
   place for an existing sticker (`new-sticker.tsx:186` prefers `photoLocation`, which is null when editing).
   Keep the original saved location as a fallback.
7. **Reverse geocode failures** are swallowed (`location.ts:43`), leaving `placeName` null and the label
   "Saved location"; there is no retry. Add a lazy re-geocode when a sticker with coordinates but no name is
   opened.
8. `describePoint` is called for EXIF during pick (`pick-image.ts:62`) which blocks the picker result on
   network; run it after navigation instead.
9. The location icon in the drawer header uses a raw `18` padding and `Pressable` thumbnails are 84 pt cells
   with 4 pt margins (≈76 pt hit area) — OK, but tokenise.

## Change
Add `lib/spots.ts` (shared grouping), `lib/place-radius.ts`; fix 3, 4, 6, 7, 8.

## Checks
Stickers at 0°/0°, ±180°, high latitude; 200 spots; Android Google Maps marker performance; offline geocode;
dark-mode map style.
