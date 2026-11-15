# 02 · Single-sticker card share (P2)

## Issues
- `share-sticker.tsx:160` writes the captured PNG to the cache each time and never deletes it; the OS clears
  cache eventually, but repeated sharing of full-resolution cards adds up. Delete in `finally`.
- The catch (`:184`) reports every failure as "Something went wrong while making the card", including a user
  cancelling the share sheet on Android (`Sharing.shareAsync` can reject). Separate "cancelled" from "failed".
- `captureRef` runs while the card is at rest but `await pause(520)` plays the postmark; with reduced motion the
  animations jump to the end (good) but the pauses still wait 520 ms + `Duration.fast`; skip them when
  `AccessibilityInfo.isReduceMotionEnabled()` is true.
- The share card embeds a QR code (`react-native-qrcode-svg`, the only user of that package): confirm what it
  encodes and that it is not a dead link; if it points at nothing yet, hide it.
- Hard-coded paper/ink colours in `share-card.tsx:22-24,92,101,255-261` are intentional art; keep, but
  document them as the card palette in `theme.ts` so "no arbitrary colours" has a stated exception.
- Locked packs: the sticker route has no lock check (stickers/02) so a card can be shared from a stale screen.
- Sharing a GIF sticker produces a static card; state it in the sheet.

## Change
Cleanup of temp file, cancel handling, reduced-motion pauses, QR decision, palette documentation.

## Checks
Cancel the sheet (iOS + Android), reduce motion on, share twice quickly, dark mode card preview, GIF sticker.
