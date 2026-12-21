import type { Unchecked } from "@/common/json-body.pipe";
import type { Visibility } from "@stickere/shared/social/rules";

/** POST /api/packs and PATCH /api/packs/:id. Friends only and closed to friends' stickers by default. */
export type PackSettingsDto = Unchecked<{ name: string; visibility: Visibility; friendsCanAdd: boolean; listed: boolean }>;

/** POST /api/packs/:id/stickers. */
export type AddStickerDto = Unchecked<{
  name: string;
  emojis: string[];
  mimeType: string;
  width: number;
  height: number;
  /** Base64. */
  image: string;
  /** Base64 Ogg Opus, made by `/api/sound`. */
  sound: string;
  soundDurationMs: number;
  /** The shared sticker this one remixes, for the credit. */
  remixOf: string;
}>;
