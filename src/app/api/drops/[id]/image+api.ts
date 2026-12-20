import { getRequestUser } from "@/lib/auth/server";
import { canSeeDrop, findDrop, hasCollected } from "@/lib/social/drops-server";
import { notFound, unauthorized } from "@/lib/social/server";

/** A drop's picture: for its author, and for friends who collected it. */
export async function GET(request: Request, { id }: Record<string, string>) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const drop = await findDrop(id);
  if (!drop || !(await canSeeDrop(drop, user.id))) return notFound();
  if (drop.authorId !== user.id && !(await hasCollected(id, user.id))) return notFound();
  return new Response(new Uint8Array(drop.image), {
    headers: { "content-type": drop.mimeType, "cache-control": "private, max-age=604800, immutable" },
  });
}
