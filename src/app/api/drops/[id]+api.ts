import { eq } from "drizzle-orm";

import { stickerDrop } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";
import { findDrop } from "@/lib/social/drops-server";
import { json, notFound, unauthorized } from "@/lib/social/server";

/** Picks the user's own drop back up. Friends who already collected it keep their copy. */
export async function DELETE(request: Request, { id }: Record<string, string>) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const drop = await findDrop(id);
  if (!drop || drop.authorId !== user.id) return notFound();
  await backupDb.delete(stickerDrop).where(eq(stickerDrop.id, id));
  return json({ ok: true });
}
