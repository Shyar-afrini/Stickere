# 01 · Year boundaries and states (P2)

## Issues
- **January shows an empty year.** `rewind.tsx:8` and `rewind-banner.tsx:79` use `new Date().getFullYear()`; on
  1 Jan the story for the year just finished is unreachable. Show the previous year's Rewind from 1 Dec to
  31 Jan, or add a year picker over years that have stickers.
- **Computed once** with `useState(() => computeRewind(...))`; new stickers made after opening are not
  reflected (acceptable) — but reopening after edits must recompute (it does, as the route remounts).
- **Zero-sticker year:** `total === 0` — verify the banner hides and the route cannot be reached via a deep
  link; add an `EmptyState` fallback in `rewind-story.tsx`.
- **Timezones:** `createdAt` is stored in seconds (`timestamp` mode) and compared to local `new Date(year, …)`;
  travelling users get stickers on the wrong day/month. Acceptable, document.
- **Counts by `createdAt`, not capture date.** Stickers made from old photos (Ideas) count for the year they
  were made; say "made in 2026" not "memories from 2026".
- **Locked packs excluded via `inOpenPack()`** (good) — but a user with all packs locked gets a banner that
  shows 0; hide the banner when `total === 0`.
- `topPlaces` etc. use `shortPlace`; ties are alphabetical — fine.
- `rewind-story.tsx:135` uses a raw `rgba(0,0,0,0.5)` scrim (design-system/01).
- Story slides auto-advance? Verify pause on press/hold and reduced-motion handling (the file does reference
  reduced motion).

## Change
Year selection rule + empty state + banner hide; scrim token.

## Checks
Dec 31 / Jan 1 / Feb 1, 0 stickers, 1 sticker, all packs locked, 5000 stickers (query time), RTL text.
