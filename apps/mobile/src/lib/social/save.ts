import { createPack, createSticker } from "@/db/mutations";

import { downloadSticker } from "./client";
import type { SharedPackDetail } from "@stickere/shared/social/rules";

/**
 * Saves a friend's shared pack as a new pack on this phone, so it can go to WhatsApp and be edited. Every sticker
 * keeps credit to whoever made it. Returns the new pack's id.
 */
export async function saveSharedPack(
  pack: SharedPackDetail,
  myId: string,
  onProgress?: (done: number, total: number) => void,
) {
  const local = createPack({ name: pack.name, author: pack.isMine ? undefined : `@${pack.owner.handle}` });
  let done = 0;
  onProgress?.(done, pack.stickers.length);
  for (const sticker of pack.stickers) {
    const { imageUri, soundUri } = await downloadSticker(pack.id, sticker);
    // Credit goes to the original maker when this one is a remix, otherwise to whoever added it.
    const creditTo = sticker.remixOf ?? sticker.author;
    await createSticker({
      packId: local.id,
      name: sticker.name,
      sourceUri: imageUri,
      width: sticker.width,
      height: sticker.height,
      mimeType: sticker.mimeType,
      emojis: sticker.emojis,
      sound: soundUri && sticker.soundDurationMs ? { uri: soundUri, durationMs: sticker.soundDurationMs } : undefined,
      credit: creditTo.id === myId ? undefined : { remixOfId: sticker.id, handle: creditTo.handle },
    });
    onProgress?.(++done, pack.stickers.length);
  }
  return local.id;
}
