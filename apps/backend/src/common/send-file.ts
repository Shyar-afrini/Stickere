import { StreamableFile } from "@nestjs/common";
import type { Response } from "express";

/**
 * An image, sound or file answer. Stickers, entries and drops never change once made (editing makes a new one), so
 * phones may cache them for a week; `isPublic` lets shared caches keep public ones too.
 */
export function sendFile(
  res: Response,
  data: Uint8Array,
  type: string,
  { cache, isPublic = false }: { cache: boolean; isPublic?: boolean } = { cache: true },
) {
  if (cache) res.setHeader("cache-control", `${isPublic ? "public" : "private"}, max-age=604800, immutable`);
  return new StreamableFile(data, { type, length: data.length });
}
