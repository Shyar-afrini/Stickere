import { getRequestUser } from "@/lib/auth/server";
import { creatorPacks, findCreator } from "@/lib/social/creators-server";
import { linkPage } from "@/lib/social/link-page";
import { stickerImagePath } from "@stickere/shared/social/rules";

/**
 * A creator's link. Public profiles show their bio and the covers of their public packs; a private profile (or a
 * handle nobody has) shows nothing about the person, only the button to open the app.
 */
export async function GET(request: Request, { handle }: Record<string, string>) {
  const appUrl = `stickere://creator/${encodeURIComponent(handle)}`;
  const creator = await findCreator(handle);
  if (creator?.isPublic) {
    const user = await getRequestUser(request);
    // Signed-out visitors (most of them) see only public packs; a block still hides everything.
    const packs = (await creatorPacks(creator, user?.id ?? null)).filter((pack) => pack.visibility === "public");
    return linkPage({
      title: `${creator.name} (@${creator.handle})`,
      description: creator.bio || `Stickers by @${creator.handle} on Stickerê.`,
      appUrl,
      images: packs.flatMap((pack) => (pack.coverStickerId ? [stickerImagePath(pack.id, pack.coverStickerId)] : [])),
    });
  }
  return linkPage({
    title: "A creator on Stickerê",
    description: "Open Stickerê to see their stickers.",
    appUrl,
    status: creator ? 200 : 404,
  });
}
