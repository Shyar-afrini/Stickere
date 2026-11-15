# 01 · Secrets and repo hygiene (P0)

## Finding
`password.txt` (16 bytes) is **tracked by git** at the repo root (`git ls-files password.txt`). Its content was
deliberately not read during the audit. Treat whatever it holds as compromised if the repo was ever pushed.

## Steps (owner decides each)
1. Look at the file yourself; identify what it unlocks. **Rotate that credential first.**
2. `git rm --cached password.txt`, add `password.txt` (and `*.txt` secrets patterns, `.env*` incl.
   `.env`, `*.keystore`, `google-services.json` if private) to `.gitignore`. Existing patterns cover `*.jks`,
   `*.p8/12`, `*.key`, `*.pem`, `.env*.local` but **not** `.env`, `.env.local` variants without the `local`
   suffix, or `*.keystore`.
3. If the remote is shared or public, rewrite history (`git filter-repo --path password.txt --invert-paths`)
   and force-push only with the team's agreement; otherwise rotation is the real fix.
4. Add a pre-commit secret scan (gitleaks) and a CI job running it.
5. Check `eas.json` and `app.json` for API keys (Google Maps key for `react-native-maps` on Android belongs in
   EAS secrets/`app.config.ts` with restrictions, not in committed JSON).
6. Unused auth deps (`better-auth`, `@better-auth/expo`) suggest a removed backend; confirm no stale
   endpoints/keys remain in git history or `eas.json`.

## Checks
`git ls-files | grep -iE 'pass|secret|key|token|\.env'` returns nothing sensitive; `git log -p -- password.txt`
reviewed for earlier values.
