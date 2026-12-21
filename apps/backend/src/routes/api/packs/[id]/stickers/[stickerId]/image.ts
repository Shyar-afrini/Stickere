import { stickerFile } from "@/lib/social/sticker-file";

/** The sticker's image, for whoever can see its pack. */
export const GET = (request: Request, params: Record<string, string>) => stickerFile(request, params, "image");
