import Constants from "expo-constants";

/** The only place the auth URL and the accounts flag are read. */
export const SCHEME = "stickere";

/** Build-time switch (`EXPO_PUBLIC_FEATURE_ACCOUNTS=1`). Off: no client, no network call, no Account UI. */
export const ACCOUNTS_ENABLED =
  process.env.EXPO_PUBLIC_FEATURE_ACCOUNTS === "1";

let cached: string | null = null;

/** The port `npm run dev` serves the API on (apps/backend). */
const DEV_API_PORT = 3000;

/**
 * In development the API (apps/backend) runs on the same computer as the Expo dev server the app was loaded from, so
 * that computer's address is used with the API's port: it is right on a simulator, an emulator and a phone on the
 * same network, where `localhost` is not. A tunnel host carries no port and can't reach the API: set
 * `EXPO_PUBLIC_AUTH_URL` then.
 */
function devServerUrl() {
  const host = Constants.expoConfig?.hostUri;
  if (!__DEV__ || !host?.includes(":")) return null;
  return `http://${host.slice(0, host.lastIndexOf(":"))}:${DEV_API_PORT}`;
}

/**
 * The validated URL of the API (`/api/auth`, `/api/backup`, `/api/sound`): `EXPO_PUBLIC_AUTH_URL`, the deployed
 * server on Railway. In development, leaving it empty uses the API running on the dev server's computer (sounds
 * need ffmpeg installed there). Throws when neither is set, or on plain http outside development.
 */
export function getAuthUrl(): string {
  if (cached) return cached;
  const url =
    process.env.EXPO_PUBLIC_AUTH_URL?.trim().replace(/\/+$/, "") ||
    devServerUrl();
  if (!url) throw new Error("EXPO_PUBLIC_AUTH_URL is not set.");
  if (!__DEV__ && !url.startsWith("https://")) {
    throw new Error("EXPO_PUBLIC_AUTH_URL must be https:// outside development.");
  }
  cached = url;
  return url;
}
