/** The only place the Authentik URL and the accounts flag are read. */
export const APP_ID = "stickere";
export const SCHEME = "stickere";

/** Build-time switch (`EXPO_PUBLIC_FEATURE_ACCOUNTS=1`). Off: no provider, no network call, no Account UI. */
export const ACCOUNTS_ENABLED =
  process.env.EXPO_PUBLIC_FEATURE_ACCOUNTS === "1";

let cached: string | null = null;

/** The validated server URL. Throws when it is missing, or plain http outside development. */
export function getAuthUrl(): string {
  if (cached) return cached;
  const url = process.env.EXPO_PUBLIC_AUTHENTIK_URL?.trim().replace(/\/+$/, "");
  if (!url) throw new Error("EXPO_PUBLIC_AUTHENTIK_URL is not set.");
  if (!__DEV__ && !url.startsWith("https://")) {
    throw new Error(
      "EXPO_PUBLIC_AUTHENTIK_URL must be https:// outside development.",
    );
  }
  cached = url;
  return url;
}
