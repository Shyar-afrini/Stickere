# 02 · Pack form (P1/P2)

## Today and issues
- `pack-form.tsx:75` runs its own `ImagePicker.launchImageLibraryAsync` (quality 0.9, square crop, no
  `preferredAssetRepresentationMode`) while `lib/pick-image.ts` is the app's picker. HEIC covers may not
  decode the same way; options drift over time.
- `pack-form.tsx:105` copies the picked cover into storage *before* the DB write; if `updatePack` /
  `createPack` throws, the copied file leaks (the `catch` at `:117` does not delete it).
- `pack-form.tsx:48` snapshots `existing` once with `useState`; a pack renamed elsewhere, or deleted while
  the sheet is open, saves over stale data or updates nothing (`updatePack` on a missing id is a silent no-op).
- Name has no max length and duplicates are allowed; the packs grid and WhatsApp/Telegram titles can overflow
  (WhatsApp limits pack name to 128 chars, publisher to 128).
- Header Save (`:137`) disables on `!canSave`; the body button (`:210`) also disables on `editing && !dirty`.
  Two Save buttons, two rules.
- `onSubmitEditing` saves from the name field even when the sheet is not dirty.
- Editing a pack from the sheet variant while its sticker count is 0 is fine; editing a locked pack depends on
  the caller having unlocked it — the form itself does not check `useLockState`.

## Change
1. Extract `pickCoverImage()` into `lib/pick-image.ts` (shared options, returns `{uri}`), use it here.
2. Wrap save: on failure delete the freshly copied cover; on success delete the replaced one (already done).
3. `updatePack` returns the affected row count; the form shows "This pack no longer exists." if 0.
4. Cap name (60), author (40), description (500) with `maxLength` and a footer counter like the story field
   in `new-sticker.tsx:363`.
5. One `canSubmit = canSave && (!editing || dirty)` used by both buttons.
6. If the pack is locked and not in `unlockedPacks`, render `LockScreen` instead of the form.

## Checks
HEIC cover on iPhone, large JPEG on Android, offline, cancel with dirty form (discard sheet), keyboard open on
small phones, VoiceOver/TalkBack labels on Save.
