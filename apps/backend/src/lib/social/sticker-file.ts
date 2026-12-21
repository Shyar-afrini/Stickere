import { and, eq } from "drizzle-orm";

import { sharedSticker } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";
import { SOUND_MIME_TYPE } from "@stickere/shared/sound/format";

import { canView, findPack } from "./packs-server";
import { notFound } from "./server";

/**
 * Server-only. Sends one shared sticker's image or sound. A sticker never changes once added (editing makes a new
 * one), so phones may keep it in their cache for a long time.
 */
export async function stickerFile(
  request: Request,
  { id, stickerId }: Record<string, string>,
  kind: "image" | "sound",
) {
  const user = await getRequestUser(request);
  const pack = await findPack(id);
  if (!pack || !(await canView(pack, user?.id ?? null))) return notFound();
  const [row] = await backupDb
    .select({ image: sharedSticker.image, sound: sharedSticker.sound, mimeType: sharedSticker.mimeType })
    .from(sharedSticker)
    .where(and(eq(sharedSticker.id, stickerId), eq(sharedSticker.packId, id)));
  const data = kind === "image" ? row?.image : row?.sound;
  if (!row || !data) return notFound();
  return new Response(new Uint8Array(data), {
    headers: {
      "content-type": kind === "image" ? row.mimeType : SOUND_MIME_TYPE,
      "cache-control": pack.visibility === "public" ? "public, max-age=604800, immutable" : "private, max-age=604800, immutable",
    },
  });
}
