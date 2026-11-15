# Dependencies and config

**Status:** needs cleanup. `npx tsc --noEmit` passes. `npx expo lint` reports 1 error:
`src/hooks/use-color-scheme.web.ts:11` (`react-hooks/set-state-in-effect`).

**Files:** `package.json`, `app.json`, `eas.json`, `.gitignore`, `password.txt`, `.npmrc`, `plugins/`.

Plans:
- [01-secrets-and-repo-hygiene.md](01-secrets-and-repo-hygiene.md)
- [02-dependencies-permissions-and-lint.md](02-dependencies-permissions-and-lint.md)
