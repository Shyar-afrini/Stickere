import { getRequestUser } from "@/lib/auth/server";
import { discoverPacks } from "@/lib/social/creators-server";
import { json } from "@/lib/social/server";

/** Public packs their creators chose to show in Discover, the most saved first. */
export async function GET(request: Request) {
  const user = await getRequestUser(request);
  return json({ packs: await discoverPacks(user?.id ?? null) });
}
