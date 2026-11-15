# Cloud backup (`@nexus/files` integration)

**Status:** planned, nothing built in the app. The package side is finished: `@nexus/files` **0.3.0** (published to the Kakon registry; source in `~/Programing/Nexus-Files`). Still open: publish `@authentik/auth` 2.5.0 and enable personal organizations on the hub. The backup service (`stickere-backup`) does not exist yet.

Architecture and decisions (Authentik repo): `Authentik/plans/authentik-auth/stickere-app/08-backup-architecture.md` (service + Postgres + B2, one personal organization per user, backup is the first account feature, sign-in stays optional). This folder is the **app-side** plan.

Plans:
- [01-nexus-files-integration.md](01-nexus-files-integration.md): versions, data mapping, the client module, upload / restore / sync algorithms, UI, error handling, tests, rollout.

Related: [storage-and-data/02](../storage-and-data/02-image-storage.md) (resize + thumbnails before upload), [storage-and-data/03](../storage-and-data/03-orphans-backup-and-restore.md) (offline zip export stays as the no-account safety net).
