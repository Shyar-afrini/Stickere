import { getRequestUser } from "@/lib/auth/server";
import { canSeeCreator, creatorPacks, creatorPage, findCreator } from "@/lib/social/creators-server";
import { json, notFound } from "@/lib/social/server";

/**
 * A creator page: name, @handle, bio and the packs the viewer may open. Public profiles answer anyone; private ones
 * only their friends (and themselves). Otherwise it answers like a handle nobody has.
 */
export async function GET(request: Request, { handle }: Record<string, string>) {
  const user = await getRequestUser(request);
  const viewerId = user?.id ?? null;
  const creator = await findCreator(handle);
  if (!creator || !(await canSeeCreator(creator, viewerId))) return notFound();
  return json({ creator: creatorPage(creator, viewerId), packs: await creatorPacks(creator, viewerId) });
}
