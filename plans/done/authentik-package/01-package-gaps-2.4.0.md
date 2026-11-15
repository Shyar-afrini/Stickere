# 01 · Remaining work in the `@authentik/auth` package

**Status: items 1–11 done in 2.4.0** in the package repo (`~/Programing/Authentik`; **published**, the registry serves 2.4.0; the app is still on 2.3.0). Item 12 was not done and moved to `authentik-auth/authentik-package/01-open-work.md`. Two defects found while verifying against a real hub were also fixed (see below).

For the **package repository** (current published version 2.3.0), not Stickerê. Each gap was confirmed against the published `dist` while integrating; Stickerê works around them today. The package's finished roadmap is earlier roadmap work; these are the leftovers.

| # | Gap | Evidence | Proposed change | Version |
|---|---|---|---|---|
| 1 | **No sign-up form.** `expo-ui` ships `SignInForm` only; sign-up means hand-built fields. | `expo-ui/index.d.ts` exports `SignInForm, OtpInput, OrganizationSwitcher, SessionList, AccountScreen` | `SignUpForm` with the same `slots`/`messages`/`labels` API, calling `useAuth().signUp.email`, mapping `USER_ALREADY_EXISTS`/`WEAK_PASSWORD`; honour `fetchAuthMethods().signUp` if the server reports it. | minor |
| 2 | **No forgot-password / verify-email / reset actions**, although `handleAuthLink` classifies those links. | no `requestPasswordReset`, `resetPassword`, `verifyEmail` in `dist/expo/index.js` | Add to `useAuth()`: `requestPasswordReset(email)`, `resetPassword({ token, newPassword })`, `verifyEmail(token)`, typed outcomes; optional `ForgotPasswordForm`. Wire `redirectTo` to the app scheme. | minor |
| 3 | **No two-factor setup component.** Hooks exist (`useAccount().enableTwoFactor…`), but each app rebuilds QR + backup-codes + confirm flow; `AccountScreen` is a bare render prop. | `AccountScreen` children get only `user/offline/signOut/account` | `TwoFactorSetup` headless component (password → `totpURI` render slot → backup codes once → confirm), QR via a slot so the package stays dependency-free. | minor |
| 4 | **`auth-methods` lacks sign-up flag** (`password, social, emailOtp, magicLink, passkey, twoFactor, accountDeletion, emailChange`). Apps can't tell if in-app sign-up is enabled. | `fetchAuthMethods` return type | Server route + type add `signUp: boolean`; apps hide the screen otherwise. (Server and package change.) | minor |
| 5 | **No email-change / change-password UI blocks** and no `useSessions` list helper for labels (user agent is a raw string). | `SessionInfo.userAgent` | Parse a short device label (`"iPhone · Safari"`) in the package, add `ChangePasswordForm`. | minor |
| 6 | **`useBiometricGate` has no local-PIN fallback hook.** `"unavailable"` leaves each app to invent one. | `biometric.d.ts` | Accept an optional `fallback: () => Promise<boolean>` so the app passes its PIN prompt. | minor |
| 7 | **Native Apple sign-in isn't wrapped.** `signIn.social("apple", idToken)` exists, but the `expo-apple-authentication` + nonce dance is manual, and Apple is mandatory when any social login exists. | `ExpoMethods.social` comment | `signInWithApple(AppleAuthModule)` helper that generates the nonce, calls the module and `signIn.social`. | minor |
| 8 | **Name can be `null` in `AuthentikUser`**, which breaks strict UI props (hit while integrating). | `useAuth().user.email` is `string \| null` | Document nullability in types/README; consider `name: string` fallback to the email local part. | patch |
| 9 | **Config plugin has no `url`-from-env.** `url` must be literal in `app.json`; production domain needs `app.config.js`. | `plugin/index.cjs` options | Read `EXPO_PUBLIC_AUTHENTIK_URL` when `url` is absent for the http/https validation. | patch |
| 10 | **No `.npmrc`/registry quickstart for EAS** (`VERDACCIO_AUTH`, scope mapping). | integration had to discover it | README section: scope mapping, read-only automation token, EAS secret. | docs |
| 11 | **Push-token docs/tests**: server stores tokens only; apps need the sender story. | `usePushToken` docs | Example backend snippet using `verify` + Expo push; add the Maestro/CI coverage. | docs |
| 12 | **CI proof against Stickerê's stack** (Expo SDK 58, RN 0.88, React 19 Compiler enabled). The app's `expo export --platform android` bundled fine; iOS export and a device run are unverified. | n/a | Add the React Compiler flag and `expo-router` `+native-intent` sample to `smoke/expo`. | CI |

## Acceptance
Stickerê can delete its hand-built pieces for items 1–3, 5–7 and use `ForgotPasswordForm`/`resetPassword` for link handling, with the package's tests and `smoke/expo` green on SDK 54/57/58 and a changelog entry per minor. Items 4 (server) and 2 (links) unblock Stickerê plan 07 #3 and #5.


## Outcome per item
1. Done: `SignUpForm`
2. Done: `requestPasswordReset`, `resetPassword`, `verifyEmail`, `ForgotPasswordForm`, `ResetPasswordForm`; reset mails link to `<scheme>://reset-password`
3. Done: `TwoFactorSetup` (QR is a slot)
4. Done: server and `fetchAuthMethods` report `signUp`
5. Done: `ChangePasswordForm`, `useSessions().list()` returns `label`; email-change UI stays app-side (one field + `useAccount().changeEmail`)
6. Done: `useBiometricGate(local, { fallback })`
7. Done: `useAuth().signIn.apple(AppleAuthentication, Crypto)`
8. Done: `user.name` falls back to the email local part
9. Done: plugin reads `EXPO_PUBLIC_AUTHENTIK_URL`
10. Done: README "Registry and EAS"
11. Done: README "Push notifications" (sender snippet); server route covered by `phone-account.e2e.test.ts`
12. **Open**: not attempted. Adding `babel-plugin-react-compiler` and an Expo Router sample to `smoke/expo` means new dependency versions that cannot be checked without a CI run; do it as its own change and watch the first `expo-smoke` run.

## Found while closing these (both fixed in 2.4.0)
- **Sessions were never stored on a phone.** The hub names its cookies `authentik.*`, but `@better-auth/expo` looks for `better-auth.*` unless `cookiePrefix` is set, so after a successful sign-in secure storage stayed empty. `createExpoClient` now sets `cookiePrefix: "authentik"`. **Any app still on 2.3.0 has this bug**: bump to 2.4.0.
- **Calls to an application backend were refused.** Backends accept a session only as `authentik_<app>.*` cookies and drop the hub's names, but `authHeaders` sent the hub's. `authHeaders(client, orgId, app)` and `useAuthenticatedFetch()` now rename it; direct calls to the Authentik server keep passing no `app`.
Both were caught by the existing `native.e2e.test.ts` against a local hub, which also passes after the fix.

## Server changes made alongside
`AUTH_ALLOW_SIGNUP` is reported as `signUp`; `.env.example` documents the phone/self-service switches; self-service deletion also refuses the only member of an organization; new `phone-account.e2e.test.ts`.
