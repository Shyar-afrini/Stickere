import * as SecureStore from "expo-secure-store";
import { createExpoClient, type ExpoClient } from "@authentik/auth/expo";

import { SCHEME, getAuthUrl } from "./config";

let client: ExpoClient | null = null;

/** One client for the whole app, created on first use so a build with accounts off never touches it. */
export function getAuthClient(): ExpoClient {
  client ??= createExpoClient({
    url: getAuthUrl(),
    scheme: SCHEME,
    storage: SecureStore,
    // Only email + password and two-factor for now; add `emailOtp`, `magicLink` or `social` once product decides.
    methods: {},
  });
  return client;
}
