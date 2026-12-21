import { MAX_SHARED_IMAGE_BYTES, MAX_STICKER_NAME, SHARED_IMAGE_TYPES, imageMatchesType } from "@stickere/shared/social/rules";

/**
 * Reads the image part of a sticker upload (shared packs, challenge entries, drops): the app sends the
 * picture as base64 in JSON with its type and size, and the server checks the bytes really are that type.
 */

/** Base64 to bytes, or null when the value isn't base64. */
export const decodeBase64 = (value: unknown) => {
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) return null;
  return new Uint8Array(Buffer.from(value, "base64"));
};

/** The image fields of an upload DTO, unchecked. */
export type ImageUpload = { name?: unknown; mimeType?: unknown; width?: unknown; height?: unknown; image?: unknown };

export type ParsedImage = { name: string; mimeType: string; width: number; height: number; image: Uint8Array };

/** The checked image, or the API error to answer with. */
export function parseImageUpload(body: ImageUpload): ParsedImage | { error: "INVALID_STICKER" | "TOO_LARGE" } {
  const name = typeof body.name === "string" ? body.name.trim().slice(0, MAX_STICKER_NAME) : "";
  const mimeType =
    typeof body.mimeType === "string" && (SHARED_IMAGE_TYPES as readonly string[]).includes(body.mimeType)
      ? body.mimeType
      : null;
  const width = Number(body.width);
  const height = Number(body.height);
  const image = decodeBase64(body.image);
  if (!mimeType || !image || !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    return { error: "INVALID_STICKER" };
  }
  if (image.length > MAX_SHARED_IMAGE_BYTES) return { error: "TOO_LARGE" };
  if (!imageMatchesType(image, mimeType)) return { error: "INVALID_STICKER" };
  return { name: name || "Sticker", mimeType, width, height, image };
}

/** The most a JSON image upload can weigh: base64 is a third bigger than the bytes, plus room for the rest. */
export const MAX_IMAGE_BODY_BYTES = Math.ceil((MAX_SHARED_IMAGE_BYTES * 4) / 3) + 16 * 1024;
