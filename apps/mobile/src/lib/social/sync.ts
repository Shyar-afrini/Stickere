import type { SharedPackDetail } from "@stickere/shared/social/rules";

/**
 * What a pack update has to do: remove the owner's stickers that are no longer on this phone (deleted, or changed
 * and so due to go up again), and upload the stickers the shared copy doesn't have. Stickers friends added stay.
 */
export function planSync<T extends { sharedId: string | null }>(local: T[], shared: SharedPackDetail) {
  const onServer = new Set(shared.stickers.map((sticker) => sticker.id));
  const kept = new Set(local.map((sticker) => sticker.sharedId).filter((id) => id !== null));
  return {
    remove: shared.stickers.filter((sticker) => sticker.author.id === shared.owner.id && !kept.has(sticker.id)),
    upload: local.filter((sticker) => !sticker.sharedId || !onServer.has(sticker.sharedId)),
  };
}
