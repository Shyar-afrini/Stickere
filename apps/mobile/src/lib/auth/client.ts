import { expoClient } from "@better-auth/expo/client";
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";

import { SCHEME, getAuthUrl } from "./config";

const createClient = () =>
  createAuthClient({
    baseURL: getAuthUrl(),
    plugins: [
      expoClient({
        scheme: SCHEME,
        storagePrefix: SCHEME,
        storage: SecureStore,
      }),
    ],
  });

type AuthClient = ReturnType<typeof createClient>;
let client: AuthClient | null = null;

/** One client for the whole app, created on first use so a build with accounts off never touches it. */
export function getAuthClient(): AuthClient {
  client ??= createClient();
  return client;
}
