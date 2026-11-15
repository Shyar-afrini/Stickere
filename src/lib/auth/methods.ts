import { useEffect, useState } from "react";
import { fetchAuthMethods } from "@authentik/auth/expo";

import { getAuthUrl } from "./config";

type Methods = Awaited<ReturnType<typeof fetchAuthMethods>>;
let pending: Promise<Methods> | null = null;

/** What the server offers, fetched once per launch. `null` until known (or when the server can't be reached). */
export function useAuthMethods(): Methods | null {
  const [methods, setMethods] = useState<Methods | null>(null);
  useEffect(() => {
    let live = true;
    pending ??= fetchAuthMethods(getAuthUrl());
    pending
      .then((value) => live && setMethods(value))
      .catch(() => {
        pending = null;
      });
    return () => {
      live = false;
    };
  }, []);
  return methods;
}
