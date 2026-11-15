import { useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useMemo, type ReactNode } from "react";
import { AuthentikExpoProvider, secureStoreCache } from "@authentik/auth/expo";

import { getAuthClient } from "./client";
import { ACCOUNTS_ENABLED, APP_ID, getAuthUrl } from "./config";

function Enabled({ children }: { children: ReactNode }) {
  const router = useRouter();
  const cache = useMemo(() => secureStoreCache(SecureStore), []);
  return (
    <AuthentikExpoProvider
      client={getAuthClient()}
      app={APP_ID}
      url={getAuthUrl()}
      cache={cache}
      navigate={(path) => router.replace(path as never)}
    >
      {children}
    </AuthentikExpoProvider>
  );
}

/** Mounts the Authentik provider only when accounts are switched on; otherwise the app is exactly as before. */
export function AuthProvider({ children }: { children: ReactNode }) {
  return ACCOUNTS_ENABLED ? <Enabled>{children}</Enabled> : <>{children}</>;
}
