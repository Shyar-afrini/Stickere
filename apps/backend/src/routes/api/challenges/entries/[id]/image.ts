import { getRequestUser } from "@/lib/auth/server";
import { canSeeEntry, circleOf, findEntry } from "@/lib/social/challenges-server";
import { notFound, unauthorized } from "@/lib/social/server";

/** An entry's picture, for whoever may see the entry. Entries never change, so phones may cache it. */
export async function GET(request: Request, { id }: Record<string, string>) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const entry = await findEntry(id);
  if (!entry || !canSeeEntry(entry, user.id, await circleOf(user.id))) return notFound();
  return new Response(new Uint8Array(entry.image), {
    headers: { "content-type": entry.mimeType, "cache-control": "private, max-age=604800, immutable" },
  });
}
