import { getRequestUser } from "@/lib/auth/server";
import { stickerImagePath } from "@stickere/shared/social/rules";
import { canView, detail, findPack } from "@/lib/social/packs-server";
import { linkPage } from "@/lib/social/link-page";

/**
 * A pack's share link. Public packs show their stickers here; friends-only ones only say there is a pack and offer
 * to open the app, which checks the friendship after sign-in.
 */
export async function GET(request: Request, { id }: Record<string, string>) {
  const appUrl = `stickere://shared/${encodeURIComponent(id)}`;
  const pack = await findPack(id);
  const user = await getRequestUser(request);
  if (pack && pack.visibility === "public" && (await canView(pack, user?.id ?? null))) {
    const full = await detail(pack, user?.id ?? null);
    return linkPage({
      title: full.name,
      description: `A sticker pack by @${full.owner.handle} on Stickerê. ${full.stickerCount} sticker${full.stickerCount === 1 ? "" : "s"}.`,
      appUrl,
      images: full.stickers.map((sticker) => stickerImagePath(id, sticker.id)),
    });
  }
  return linkPage({
    title: "A sticker pack for friends",
    description: "This pack is shared with friends on Stickerê. Open it in the app to see it.",
    appUrl,
    status: pack ? 200 : 404,
  });
}
