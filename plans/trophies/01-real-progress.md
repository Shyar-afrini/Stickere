# 01 · Real badge progress (P1)

## Problem
Users see "earned" badges they never earned. The tab is called **Ranks** (`_layout.tsx` tab label), the route
`leaderboard`, the page title **Trophies**: three names, and there is no ranking at all (no backend, no other
users).

## Data mapping (all derivable from existing columns)
| Badge | Rule | Source |
|---|---|---|
| First Sticker | ≥ 1 sticker | `count(stickers)` |
| Collector | ≥ 10 stickers | same |
| Globe Trotter | ≥ 5 distinct places | distinct `shortPlace(locality, placeName)` or spot cells |
| Storyteller | ≥ 5 stickers with `story` | `story IS NOT NULL AND story != ''` |
| Pack Leader | ≥ 3 packs | `count(packs)` |
| Animator | ≥ 1 `isAnimated` | column exists |
| Show Off | share 5 stickers | **needs new data**: `shares` counter in kv-store or table, incremented in `share-sticker.tsx` after `Sharing.shareAsync` resolves and in `[id].tsx` after pack export |
| Night Owl | one made 00:00–05:00 local | `createdAt` hour |
| On Fire | 7-day streak | distinct local days from `createdAt` |

## Plan
1. `lib/badges.ts`: `computeBadges(): Badge[]` returning `{ id, earned, progress, target, caption }` from SQL
   aggregates (one query per badge or one grouped query). Include locked-pack stickers in progress counts?
   Decide: **count them** (the user made them) but never reveal their content/places in captions.
2. Persist `earnedAt` the first time a badge is earned (kv-store `badges` JSON) so deleting stickers does not
   un-earn a trophy, and so a toast "New trophy: Collector" can fire from `createSticker`.
3. Page: use `useLiveQuery` where possible, otherwise recompute on focus. Sort earned first; show a progress
   bar for unearned (`3 / 5`). Use `Screen` and `useHeaderInset` like other pages; the current page uses a raw
   `ScrollView` with `insets.top + Spacing.lg` and no header, unlike every other page.
4. Rename consistently: tab "Trophies", route group `(trophies)`, remove "leaderboard"/"Ranks". Update
   `TabTrigger`, `href`, `segments` checks in `_layout.tsx`, and `app.json` if referenced.
5. Empty state for a brand-new user (0 stickers): all locked with progress 0, call to action "Make a sticker".

## Edge cases
Streak across time zones/DST, deleting stickers, clock changes (cannot un-earn), imported old photos (Ideas)
counting toward Night Owl by `createdAt` — fine.

## Checks
Fresh install, 1 / 10 sticker thresholds, deleting below a threshold, dark mode, reduced motion on the stamp
animation (`badge-stamp.tsx`), tab-bar inset.
