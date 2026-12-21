import type { Unchecked } from "@/common/json-body.pipe";

/** Where the user is, in degrees. */
export type LocationDto = Unchecked<{ latitude: number; longitude: number }>;

/** POST /api/drops: the sticker picture and where to leave it. */
export type DropStickerDto = Unchecked<{
  name: string;
  mimeType: string;
  width: number;
  height: number;
  /** Base64. */
  image: string;
  latitude: number;
  longitude: number;
}>;
