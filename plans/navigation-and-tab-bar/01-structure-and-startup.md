# 01 · Structure and startup (P2)

## Issues
- **Forced 4 s splash on every cold start** (`_layout.tsx:17`, `MIN_LOADING_MS = 4000`), even when migrations
  and fonts take 200 ms. Users with app lock wait 4 s *before* even seeing the lock. Cut to the real load time
  (keep a ≤ 800 ms minimum only if the animation needs it) and skip it entirely when resuming.
- **Migration error screen has no recovery** (`_layout.tsx:54-60`): red text, no retry, no "export/reset data",
  no way to report. Add Retry and a copy-diagnostics action; never auto-delete the DB.
- **Route naming drift**: tab "Ranks" → route `leaderboard` → page "Trophies"; tab "Inspiration" (long for the
  pill). Rename together (trophies/01, inspiration/01).
- **Sheet routes in a page stack**: `new-pack`, `new-sticker`, `share-sticker` are sheets; `pack-page` is the
  same form as a page because "a second sheet misbehaves" (`pack-form.tsx` doc comment). Two entry points for
  one form is a maintenance risk; add a test matrix or fix the second-sheet case.
- **Resume route** (`app/index.tsx`): `router.push(resume)` after `setTimeout(0)` races with the lock screen
  and the splash; if the target pack was deleted meanwhile it lands on the missing-pack state (packs/01).
- **Android back** on sheets: `gestureEnabled: false` + custom close; verify the hardware back button closes
  the sheet (and asks to discard) rather than popping the page under it. `predictiveBackGestureEnabled: false`
  in `app.json` — document why.
- **Deep links:** no `scheme` handling for pack/sticker URLs and no notification-tap routing (see
  arrival-reminders/01 #8).
- `expo-router` typed routes: many `as Href` casts (`(pages)/_layout.tsx:400-401`); enable `typedRoutes` and
  remove casts.

## Change
Startup timing, migration recovery, route renames, back-button audit, typed routes.

## Checks
Cold start with/without lock, slow device, Android hardware back from every sheet, resume after share,
corrupt-DB simulation.
