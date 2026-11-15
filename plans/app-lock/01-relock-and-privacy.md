# 01 · Relock behaviour and privacy (P0)

## Issues
1. **Stacked screens survive a relock.** Only `[id].tsx:48` checks `unlockedPacks`. `lock-state.ts:24-28`
   clears the set on background, but a `sticker`, `edit-image`, `new-sticker` or `share-sticker` screen
   already pushed above the locked pack keeps rendering its content. Fix at the data layer: a
   `useRequireUnlocked(packId)` hook used by all of them (redirect/`LockScreen`), and `sticker.tsx` must resolve
   the sticker's pack and check it.
2. **Task-switcher snapshot.** Locking happens only on `"background"` (`lock-state.ts:25`). On iOS the
   snapshot is taken on `"inactive"`, so the app switcher shows pack contents. Cover the app with the lock
   modal (or a blur) on `"inactive"` when app lock or any locked pack is unlocked; on Android set
   `FLAG_SECURE`-style behaviour via `expo-screen-capture` `preventScreenCaptureAsync` while a locked pack is
   open (decide product-wise; it also blocks screenshots).
3. **Android pickers count as "background".** Opening the photo picker, the biometric sheet, WhatsApp share or
   notification shade can fire `background`/`inactive` on Android, relocking the app mid-flow (e.g. in the
   middle of choosing a cover image, or right after sharing). Add a short grace period
   (`LOCK_GRACE_MS` ≈ 30 s configurable: "Immediately / 1 min / 5 min") and suppress relock while a
   system-owned UI the app opened is up (`beginSystemUI()/endSystemUI()` wrapper around picker, share and
   biometrics calls). Verify behaviour on real devices before choosing values.
4. **Deleting a pack or turning off a lock does not clear unlocked ids**; harmless but keep the set in sync
   with the packs table.
5. **Locked packs in other surfaces.** `inOpenPack()` excludes *locked* packs from Nearby, Map, Rewind,
   geofences (good). The pack picker in `new-sticker` lists them (stickers/01 #3), `usePacks()` returns
   their names/counts to Settings (fine), and `PackCard` hides the cover (good). Audit every new query for
   `inOpenPack()` — add a lint-style test: grep for `from(stickers)` outside `db/` and `mutations`.
6. **Notification content** names a place from `here[0]` (`geofence.ts:77`); the filter excludes locked packs
   so it cannot leak them. Keep this invariant in the plan for any future notification.

## Change
Implement 1, 3, 2 (iOS first), 5; document the grace-period decision.

## Checks
Unlock pack → open sticker → background 1 min → return (must lock); app switcher screenshot on iOS; Android
picker during cover selection; share to WhatsApp and return; rapid background/foreground; cold start with
app lock off but pack locks on.
