import { eq } from "drizzle-orm";

import { sharedPack } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";
import { MAX_PACK_NAME, type Visibility } from "@stickere/shared/social/rules";
import { canView, detail, findPack } from "@/lib/social/packs-server";
import { fail, json, notFound, readJson, unauthorized } from "@/lib/social/server";

/** One shared pack and its stickers (no file bytes). Public packs answer without signing in. */
export async function GET(request: Request, { id }: Record<string, string>) {
  const user = await getRequestUser(request);
  const pack = await findPack(id);
  // A pack someone can't see answers exactly like one that doesn't exist.
  if (!pack || !(await canView(pack, user?.id ?? null))) return notFound();
  return json({ pack: await detail(pack, user?.id ?? null) });
}

/** The owner renames it, or changes who sees it, whether friends can add, and whether it is in Discover. */
export async function PATCH(request: Request, { id }: Record<string, string>) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const pack = await findPack(id);
  if (!pack || pack.ownerId !== user.id) return notFound();
  const body = await readJson<{ name: string; visibility: Visibility; friendsCanAdd: boolean; listed: boolean }>(
    request,
  );
  if (!body) return fail("INVALID_REQUEST", 400);

  const changes: Partial<typeof sharedPack.$inferInsert> = { updatedAt: new Date() };
  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > MAX_PACK_NAME) return fail("INVALID_NAME", 400);
    changes.name = name;
  }
  if (body.visibility !== undefined) {
    if (body.visibility !== "friends" && body.visibility !== "public") return fail("INVALID_REQUEST", 400);
    changes.visibility = body.visibility;
  }
  if (body.friendsCanAdd !== undefined) changes.friendsCanAdd = body.friendsCanAdd === true;
  if (body.listed !== undefined) changes.listed = body.listed === true;
  // Discover only lists public packs: going back to friends only takes it out.
  if ((changes.visibility ?? pack.visibility) === "friends") changes.listed = false;

  const [updated] = await backupDb.update(sharedPack).set(changes).where(eq(sharedPack.id, id)).returning();
  return json({ pack: await detail(updated, user.id) });
}

/** Stops sharing: the pack and every sticker in it leave the server. Copies people saved stay on their phones. */
export async function DELETE(request: Request, { id }: Record<string, string>) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const pack = await findPack(id);
  if (!pack || pack.ownerId !== user.id) return notFound();
  await backupDb.delete(sharedPack).where(eq(sharedPack.id, id));
  return json({ ok: true });
}
