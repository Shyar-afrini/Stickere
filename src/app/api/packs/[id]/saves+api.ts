import { eq } from "drizzle-orm";

import { packSave, sharedPack } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";
import { canView, findPack } from "@/lib/social/packs-server";
import { json, notFound, unauthorized } from "@/lib/social/server";

/** Counts that the user saved this pack to their phone (once per person; not the owner), for Discover's order. */
export async function POST(request: Request, { id }: Record<string, string>) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const pack = await findPack(id);
  if (!pack || !(await canView(pack, user.id))) return notFound();
  if (pack.ownerId === user.id) return json({ saveCount: pack.saveCount });
  await backupDb.insert(packSave).values({ packId: id, userId: user.id }).onConflictDoNothing();
  const saveCount = await backupDb.$count(packSave, eq(packSave.packId, id));
  await backupDb.update(sharedPack).set({ saveCount }).where(eq(sharedPack.id, id));
  return json({ saveCount });
}
