# 03 · Settings copy and flows (P2)

## Issues
- `settings.tsx:105` renders "Unlock with Biometric Unlock" on Android (`BIOMETRIC_LABEL` already says
  "Biometric Unlock"). Make the label the full string: iOS "Face ID", Android "Fingerprint / Face Unlock";
  rows read "Unlock with Face ID" / "Use Biometrics".
- `settings.tsx:125` footer and `lock-screen.tsx:64` a11y label hard-code "Face ID"; `ScanFace` icon shows on
  fingerprint-only Androids. Choose the icon from `LocalAuthentication.supportedAuthenticationTypesAsync()`
  (Lucide `ScanFace` vs `Fingerprint`) and the label from `BIOMETRIC_LABEL`.
- `toggleFaceId` (`:62`) has no busy guard; a double tap shows two prompts.
- `toggleAppLock(true)` with a PIN already set turns the lock on with no confirmation or hint about packs; fine.
- `PinPad` copy: "Use 4 digits" and the error strings are duplicated in `pin.tsx` and `lock-screen.tsx`;
  share one `pinErrorMessage(result)`; show the remaining lockout seconds as a live countdown.
- After `setPin` in `pin.tsx:48-51` the pack lock is applied *before* `router.back()`; if the user changed the
  PIN (not enabled), nothing confirms success — add a success haptic + toast.
- `pin.tsx` has no discard protection: leaving mid-flow is fine but the `enable` intent is silently dropped.
- Locked-pack toggles list every pack including empty ones; fine. Show a lock icon on the Packs grid cards
  (check `pack-card.tsx`) so a lock is discoverable outside Settings.
- Accessibility: PIN dots need a live-region announcement ("2 of 4 digits"), keys need 44pt+ targets
  (verify `pin-pad.tsx`).

## Change
Copy/icon fixes, busy guard, shared error helper with countdown, success feedback.

## Checks
Android fingerprint-only device, no biometrics enrolled, iOS Face ID denied in Settings, VoiceOver/TalkBack on
the PIN pad, dark mode.
