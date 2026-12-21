import { Inject, Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";

import { AUTH_DB, type Database } from "@/database/database.tokens";
import { profile } from "@/database/schema/social";
import { CreatorsService } from "@/modules/creators/creators.service";
import { PacksService } from "@/modules/packs/packs.service";
import { isInviteCode, stickerImagePath } from "@stickere/shared/social/rules";

import { linkPage, type LinkPage } from "./link-page";

/** The web pages shared links open (`/p`, `/f`, `/c`) when the app isn't installed or on a computer. */
@Injectable()
export class LinksService {
  constructor(
    @Inject(AUTH_DB) private readonly authDb: Database,
    private readonly packs: PacksService,
    private readonly creators: CreatorsService,
  ) {}

  /**
   * A pack's share link. Public packs show their stickers here; friends-only ones only say there is a pack and offer
   * to open the app, which checks the friendship after sign-in.
   */
  async pack(id: string, viewerId: string | null): Promise<LinkPage> {
    const appUrl = `stickere://shared/${encodeURIComponent(id)}`;
    const pack = await this.packs.find(id);
    if (pack && pack.visibility === "public" && (await this.packs.canView(pack, viewerId))) {
      const full = await this.packs.detail(pack, viewerId);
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

  /** An invite link: names who invited (by handle only) and opens the app, which adds them as a friend. */
  async invite(code: string): Promise<LinkPage> {
    const clean = code.toLowerCase();
    const [inviter] = isInviteCode(clean)
      ? await this.authDb.select({ handle: profile.handle }).from(profile).where(eq(profile.inviteCode, clean))
      : [];
    if (!inviter) {
      return linkPage({
        title: "Invite not found",
        description: "This invite link doesn’t work anymore. Ask your friend for a new one.",
        appUrl: "stickere://",
        status: 404,
      });
    }
    return linkPage({
      title: `@${inviter.handle} invited you`,
      description: "Make stickers with your friends on Stickerê. Open the app to add them as a friend.",
      appUrl: `stickere://friend/${clean}`,
    });
  }

  /**
   * A creator's link. Public profiles show their bio and the covers of their public packs; a private profile (or a
   * handle nobody has) shows nothing about the person, only the button to open the app.
   */
  async creator(handle: string, viewerId: string | null): Promise<LinkPage> {
    const appUrl = `stickere://creator/${encodeURIComponent(handle)}`;
    const creator = await this.creators.find(handle);
    if (creator?.isPublic) {
      // Signed-out visitors (most of them) see only public packs; a block still hides everything.
      const packs = (await this.creators.packsOf(creator, viewerId)).filter((pack) => pack.visibility === "public");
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
}
