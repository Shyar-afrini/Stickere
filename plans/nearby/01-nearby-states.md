# 01 · Nearby states and cost (P2)

## Issues
- **Silent states.** No permission, no fix, or nothing nearby all render nothing (`use-nearby-stickers.ts:15`
  sets `[]`). A first-time user never learns the feature exists. Add a one-time "See stickers from places you
  are near" prompt row that asks for While-Using permission, and a quiet empty state afterwards.
- **`getCurrentPositionAsync` can hang** (indoors, GPS off) and has no timeout (`nearby.ts:27`), keeping the
  focus effect pending. Race it with a 8 s timeout and fall back to nothing.
- **Runs on every focus** of the Packs page, including each return from a sheet; throttle (e.g. ≥ 60 s since
  the last result or position change > 100 m).
- **Stale last-known position** can be hours old (`getLastKnownPositionAsync` with no `maxAge`); pass
  `{ maxAge: 5 * 60_000 }`.
- **Locked-pack leak check:** uses `inOpenPack()` which excludes *locked* packs whether or not they are
  currently unlocked — intended — but also means a user who unlocked a pack never sees its stickers in the
  strip. Document as deliberate in the code comment.
- Tapping a nearby sticker opens `sticker` outside its pack; "Back" returns to Packs, fine.
- Distances shown? `Sticker & { distance }` is computed but verify `nearby-strip.tsx` displays it, or drop it.

## Change
Add timeout, maxAge, throttle, permission prompt row; keep the strip hidden when empty after permission.

## Checks
Permission denied/while-using/always, airplane mode, GPS off, simulator custom location, 500 stickers.
