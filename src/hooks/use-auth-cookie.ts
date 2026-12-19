import { useEffect, useState } from "react";

import { getAuthClient } from "@/lib/auth/client";

let cached: string | null = null;

/** The session cookie for requests that can't go through the auth client (images, sounds), or null while it loads. */
export function useAuthCookie() {
  const [cookie, setCookie] = useState(cached);
  useEffect(() => {
    let live = true;
    void Promise.resolve(getAuthClient().getCookie()).then((value) => {
      cached = value;
      if (live) setCookie(value);
    });
    return () => {
      live = false;
    };
  }, []);
  return cookie;
}
