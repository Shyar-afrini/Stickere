import Constants from "expo-constants";

/** The only place the auth URL and the accounts flag are read. */
export const SCHEME = "stickere";

/** Build-time switch (`EXPO_PUBLIC_FEATURE_ACCOUNTS=1`). Off: no client, no network call, no Account UI. */
export const ACCOUNTS_ENABLED =
  process.env.EXPO_PUBLIC_FEATURE_ACCOUNTS === "1";

let cached: string | null = null;

/**
 * In development the API routes are served by the Expo dev server the app was loaded from, so its address is used:
 * it is right on a simulator, an emulator, a phone on the same network and a tunnel, where `localhost` is not.
 * A LAN address carries a port and is plain http; a tunnel host has none and is https.
 */
function devServerUrl() {
  const host = Constants.expoConfig?.hostUri;
  if (!__DEV__ || !host) return null;
  return `${host.includes(":") ? "http" : "https"}://${host}`;
}

/**
 * The validated URL of the Better Auth routes (`/api/auth`): the dev server in development, otherwise
 * `EXPO_PUBLIC_AUTH_URL` (the deployed server, https). Throws when it is missing, or plain http outside development.
 */
export function getAuthUrl(): string {
  if (cached) return cached;
  const url =
    devServerUrl() ??
    process.env.EXPO_PUBLIC_AUTH_URL?.trim().replace(/\/+$/, "");
  if (!url) throw new Error("EXPO_PUBLIC_AUTH_URL is not set.");
  if (!__DEV__ && !url.startsWith("https://")) {
    throw new Error("EXPO_PUBLIC_AUTH_URL must be https:// outside development.");
  }
  cached = url;
  return url;
}
