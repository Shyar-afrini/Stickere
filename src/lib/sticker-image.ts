import type { File } from "expo-file-system";
import {
  FilterMode,
  ImageFormat,
  MipmapMode,
  Skia,
} from "@shopify/react-native-skia";

/**
 * Stored stickers are kept at most this many pixels on their longest side: twice the 512 × 512 WhatsApp uses,
 * and more than the app ever shows. A photo straight from the camera is 3000–4000 px, so this alone cuts most
 * files to a tenth.
 */
export const STICKER_MAX_SIDE = 1024;
/** WebP quality for stored stickers. Keeps transparency; no visible loss at sticker sizes. */
export const STICKER_WEBP_QUALITY = 90;

export type CompactImage = {
  bytes: Uint8Array;
  width: number;
  height: number;
};

/**
 * Re-encodes an image as a WebP no larger than {@link STICKER_MAX_SIDE}. Resolves to `null` when the original
 * should be kept as it is: a GIF (re-encoding would keep only its first frame), a file Skia can't decode, or
 * when the result would not be smaller.
 */
export async function compactImage(source: File): Promise<CompactImage | null> {
  if (source.extension.toLowerCase() === ".gif") return null;

  const original = await source.bytes();
  // GIFs picked with an odd name are caught by their signature.
  if (String.fromCharCode(...original.subarray(0, 3)) === "GIF") return null;
  const image = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(original));
  if (!image) return null;

  const width = image.width();
  const height = image.height();
  const scale = Math.min(1, STICKER_MAX_SIDE / Math.max(width, height));
  const outWidth = Math.max(1, Math.round(width * scale));
  const outHeight = Math.max(1, Math.round(height * scale));

  const surface = Skia.Surface.Make(outWidth, outHeight);
  if (!surface) return null;
  const canvas = surface.getCanvas();
  canvas.clear(Skia.Color("transparent"));
  canvas.drawImageRectOptions(
    image,
    Skia.XYWHRect(0, 0, width, height),
    Skia.XYWHRect(0, 0, outWidth, outHeight),
    FilterMode.Linear,
    MipmapMode.Linear,
  );
  surface.flush();

  const bytes = surface
    .makeImageSnapshot()
    .encodeToBytes(ImageFormat.WEBP, STICKER_WEBP_QUALITY);
  if (!bytes.length || bytes.length >= original.length) return null;
  return { bytes, width: outWidth, height: outHeight };
}
