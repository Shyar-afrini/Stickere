# App lock and locked packs

**Status:** shipped, gaps. 4-digit PIN stored as salted SHA-256 in the keychain/keystore, optional biometrics,
whole-app lock on launch/background, per-pack locks. Unlock state is in memory only.

**Files:** `src/lib/security.ts`, `lock-state.ts`, `settings.ts`, `src/components/lock-screen.tsx`,
`pin-pad.tsx`, `src/app/(pages)/(packs)/pin.tsx`, `settings.tsx`, `src/db/filters.ts` (`inOpenPack`),
`src/app/_layout.tsx` (`AppLockGate`).

Plans:
- [01-relock-and-privacy.md](01-relock-and-privacy.md)
- [02-pin-security.md](02-pin-security.md)
- [03-settings-copy-and-flows.md](03-settings-copy-and-flows.md)
