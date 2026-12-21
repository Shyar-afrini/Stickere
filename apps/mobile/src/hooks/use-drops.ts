import { getAuthClient } from "@/lib/auth/client";
import { listDrops } from "@/lib/social/growth-client";

import { useRemote } from "./use-remote";

/** Friends' sticker drops (and the user's own) for the map, once signed in. Nothing at all when signed out. */
export function useDrops() {
  const { data: session } = getAuthClient().useSession();
  const remote = useRemote(session ? listDrops : null);
  return { ...remote, signedIn: Boolean(session) };
}
