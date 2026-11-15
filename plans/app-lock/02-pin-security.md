# 02 · PIN storage and brute-force resistance (P0/P1)

## Issues
1. **Lockout is in memory.** `security.ts:11-12` keeps `failures`/`lockedUntil` in module variables; force-quit
   resets them, so a 4-digit PIN (10 000 values) can be brute-forced with a quit between every 4 attempts.
   Persist `failures` and `lockedUntil` in SecureStore (or the kv-store) and use exponential back-off
   (30 s, 1 min, 5 min, 15 min…). Use a monotonic-safe clock guard (if `Date.now() < lastAttemptAt`, treat
   as locked).
2. **Weak hash.** One round of SHA-256 over `salt + pin` (`security.ts:16-22`) is trivially brute-forced if the
   keychain entry is extracted (e.g. from an unencrypted backup on Android). Use PBKDF2/scrypt-like stretching
   (many iterations via `expo-crypto` digest loops are slow in JS; prefer a native KDF module) or, better,
   keep the PIN verifier out of reach with `SecureStore` `requireAuthentication` and keychain accessibility
   `WHEN_UNLOCKED_THIS_DEVICE_ONLY`. At minimum raise the PIN to 6 digits (`PIN_LENGTH`).
3. **Constant-time compare** is not used (`:34`); low risk locally but trivial to fix.
4. **Malformed stored value:** `stored.split(":")` with a missing part yields `expected === undefined` → always
   "wrong"; user locked out forever. Provide a recovery path ("Reset app lock" that requires … what?). Decide
   the policy: there is no account, so forgotten PIN = delete locked packs' protection only after a
   biometric/device-credential check, or data loss warning.
5. **Face ID bypasses the lockout counter** (`lock-screen.tsx:25`) — expected — but a failed biometric never
   falls back with feedback; show "Face ID didn't recognise you" and keep the PIN pad usable.
6. **Disabling app lock** (`settings.tsx:56-60`) and **turning off a pack lock for an unlocked pack**
   (`:82`) need no re-authentication while the app is unlocked; acceptable if the grace period is short
   (app-lock/01 #3), otherwise require PIN to disable.
7. **Change PIN** verifies the old PIN but not biometric-only users who forgot it; same recovery question.
8. `hasPin()` is a synchronous keychain read used in render paths (`settings.tsx:33`, `lock-state.ts:11`);
   cache in memory and invalidate on `setPin`.

## Change
Persisted back-off (1), constant-time compare (3), decide 2/4 with the product owner, cache `hasPin` (8).

## Checks
5 wrong PINs → force-quit → still locked; clock change; corrupted keychain value; biometric cancel/fail;
backup/restore to a new device (keychain entry missing but `appLock` flag on → `appLockEnabled()` is false
because it ANDs `hasPin()`: good, document it).
