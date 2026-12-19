# Plans

One folder per feature. Each folder has a `README.md` (what exists today, key files, status) and numbered
plan files. Plans come from a full audit of UI consistency and business logic (2026-11-15); every finding cites
`file:line` as of that audit, so re-check the line before editing.

Priorities: **P0** data loss, security or a crash path · **P1** wrong behaviour or a broken edge case ·
**P2** consistency and polish.

Rules every plan inherits (from `CLAUDE.md` and `docs/ui-approach.md`):
- One iOS-style look on both platforms, drawn by `src/components/ui`; never stock Material widgets.
- Icons are Lucide components only. Tokens come from `src/constants/theme.ts` and `motion.ts`.
- Before a UI plan is "done": iOS + Android, light + dark, small + large screens, reduced motion, 44pt targets.

## Index

| Feature | Status | Top issue |
|---|---|---|
| [packs](packs/) | shipped, gaps | deleted/missing pack still offers "Add Sticker" (P0) |
| [stickers](stickers/) | shipped, gaps | editing a draft of a deleted sticker creates a new one (P1) |
| [sticker-editor](sticker-editor/) | shipped, gaps | every session silently autosaves a draft (P1); crop/move/color-picker plan added |
| [drafts](drafts/) | shipped, gaps | stale list; image layers depend on live stickers (P1) |
| [tags-and-emoji](tags-and-emoji/) | shipped | orphan tags never cleaned (P2) |
| [places-and-map](places-and-map/) | shipped, gaps | radius constants disagree across features (P2) |
| [arrival-reminders](arrival-reminders/) | partial | geofences never re-registered on launch (P1) |
| [nearby](nearby/) | shipped | no feedback when location is off (P2) |
| [photo-ideas](photo-ideas/) | partial | dismiss is permanent with no undo (P1) |
| [sharing](sharing/) | shipped, gaps | native errors hidden; Export offered when it must fail (P1) |
| [app-lock](app-lock/) | shipped, gaps | stacked screens survive a relock; lockout resets on force-quit (P0) |
| [rewind](rewind/) | shipped | January shows an empty year (P2) |
| [trophies](trophies/) | UI-only | fixed sample data (P1) |
| [inspiration](inspiration/) | placeholder | "Coming soon" tab in production nav (P2) |
| [navigation-and-tab-bar](navigation-and-tab-bar/) | shipped, gaps | route/label naming drift, 4 s forced splash (P2) |
| [design-system](design-system/) | partial | literal colours/spacing, 3 confirm patterns, 4 scrims (P2) |
| [storage-and-data](storage-and-data/) | shipped, gaps | foreign keys off, full-size images stored, orphan files (P0/P1) |
| authentik-auth (plans live in `~/Programing/Authentik/plans/authentik-auth/`) | app phases 1–3 done (flagged), app on `@authentik/auth` 2.3.0; 2.4.0 published, 2.5.0 (personal organizations) built, unpublished | app key + license key must stay server-side; `localhost` fails on devices |
| [cloud-backup](cloud-backup/) | planned; `@nexus/files` 0.3.0 published | publish `@authentik/auth` 2.5.0, enable personal organizations for `stickere`, build the backup service, then app schema (uuid) |
| [dependencies-and-config](dependencies-and-config/) | needs cleanup | **`password.txt` tracked in git** (P0) |

Finished plans live in [done/](done/).

## Phase 1 progress (2026-12-19)

Done in the app, not yet checked on devices:
- app-lock/01 #1–#4: `PackGate` locks every screen above a locked pack; a privacy cover hides private content
  from the app switcher; trips to the photo picker, share sheets, WhatsApp, Telegram and the biometric prompt
  (`withSystemUI`) keep the app unlocked for up to 2 minutes; unlocked ids are dropped when a lock is removed or a
  pack is deleted.
- app-lock/02 #1, #3, #5, #8: PIN attempts persist in SecureStore with growing lockouts (30 s to 1 h);
  constant-time compare; a failed biometric says so; `hasPin` is cached. #2, #4, #7 still need a product decision.
- packs/01: "Pack Not Found" state, writes refuse a missing pack, delete confirm names the sticker count.
- storage-and-data/01 #1: foreign keys enforced after migrations; restore drops links to missing rows.
- Server: `docs/server.md` (Railway deploy, tested against local Postgres). Store links on WhatsApp packs.
  Analytics and error reporting through Expo Observe (`src/lib/observe.ts`).

Suggested order: dependencies-and-config/01 → app-lock → storage-and-data → packs/stickers/drafts →
sharing → reminders/photo-ideas → design-system → trophies/inspiration.
