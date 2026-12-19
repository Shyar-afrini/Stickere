import { and, eq } from "drizzle-orm";

import { sharedSticker } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";
import { findPack } from "@/lib/social/packs-server";
import { json, notFound, unauthorized } from "@/lib/social/server";

/** Removes a sticker: the pack's owner can remove any, a friend only the ones they added. */
export async function DELETE(request: Request, { id, stickerId }: Record<string, string>) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const pack = await findPack(id);
  if (!pack) return notFound();
  const where = and(eq(sharedSticker.id, stickerId), eq(sharedSticker.packId, id));
  const [sticker] = await backupDb.select({ authorId: sharedSticker.authorId }).from(sharedSticker).where(where);
  if (!sticker || (pack.ownerId !== user.id && sticker.authorId !== user.id)) return notFound();
  await backupDb.delete(sharedSticker).where(where);
  return json({ ok: true });
}
