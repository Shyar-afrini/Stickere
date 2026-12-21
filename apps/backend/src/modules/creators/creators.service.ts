import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, inArray } from "drizzle-orm";

import { notFound } from "@/common/api-error";
import { AUTH_DB, BACKUP_DB, type Database } from "@/database/database.tokens";
import { user } from "@/database/schema/auth";
import { sharedPack } from "@/database/schema/backup";
import { profile } from "@/database/schema/social";
import { PacksService } from "@/modules/packs/packs.service";
import { FriendsGraphService } from "@/modules/social/friends-graph.service";
import { DISCOVER_PAGE, type CreatorPage } from "@stickere/shared/social/growth";
import { normalizeHandle } from "@stickere/shared/social/rules";

export type Creator = { userId: string; handle: string; bio: string; isPublic: boolean; name: string };

/** Creator pages (opt-in, public profiles) and Discover (listed public packs of public creators). */
@Injectable()
export class CreatorsService {
  constructor(
    @Inject(AUTH_DB) private readonly authDb: Database,
    @Inject(BACKUP_DB) private readonly backupDb: Database,
    private readonly graph: FriendsGraphService,
    private readonly packs: PacksService,
  ) {}

  async find(handle: string): Promise<Creator | null> {
    const [row] = await this.authDb
      .select({
        userId: profile.userId,
        handle: profile.handle,
        bio: profile.bio,
        isPublic: profile.isPublic,
        name: user.name,
      })
      .from(profile)
      .innerJoin(user, eq(user.id, profile.userId))
      .where(eq(profile.handle, normalizeHandle(handle)));
    return row ?? null;
  }

  /** Yourself, friends, and anyone at all for a public profile. Never across a block. */
  async canSee(creator: Creator, viewerId: string | null) {
    if (viewerId === creator.userId) return true;
    if (viewerId && (await this.graph.isBlocked(viewerId, creator.userId))) return false;
    return creator.isPublic || (viewerId !== null && (await this.graph.areFriends(viewerId, creator.userId)));
  }

  /**
   * A creator page: name, @handle, bio and the packs the viewer may open. Public profiles answer anyone; private ones
   * only their friends (and themselves). Otherwise it answers like a handle nobody has.
   */
  async page(handle: string, viewerId: string | null) {
    const creator = await this.find(handle);
    if (!creator || !(await this.canSee(creator, viewerId))) throw notFound();
    const page: CreatorPage = {
      person: { id: creator.userId, name: creator.name, handle: creator.handle },
      bio: creator.bio,
      isPublic: creator.isPublic,
      isMe: viewerId === creator.userId,
    };
    return { creator: page, packs: await this.packsOf(creator, viewerId) };
  }

  /** The creator's packs the viewer may open, newest first. */
  async packsOf(creator: Creator, viewerId: string | null) {
    const packs = await this.backupDb.select().from(sharedPack).where(eq(sharedPack.ownerId, creator.userId));
    const visible = [];
    for (const pack of packs) if (await this.packs.canView(pack, viewerId)) visible.push(pack);
    return this.packs.summarize(visible, viewerId);
  }

  /** Listed public packs by public creators, the most saved first. Nothing from people blocked either way. */
  async discover(viewerId: string | null) {
    const blocked = viewerId ? await this.graph.blockedIds(viewerId) : new Set<string>();
    const candidates = await this.backupDb
      .select()
      .from(sharedPack)
      .where(and(eq(sharedPack.listed, true), eq(sharedPack.visibility, "public"), eq(sharedPack.hidden, false)))
      .orderBy(desc(sharedPack.saveCount), desc(sharedPack.updatedAt))
      .limit(DISCOVER_PAGE * 2);
    const owners = [...new Set(candidates.map((pack) => pack.ownerId))];
    const publicOwners = owners.length
      ? await this.authDb
          .select({ userId: profile.userId })
          .from(profile)
          .where(and(inArray(profile.userId, owners), eq(profile.isPublic, true)))
      : [];
    const allowed = new Set(publicOwners.map((row) => row.userId));
    const packs = candidates
      .filter((pack) => allowed.has(pack.ownerId) && !blocked.has(pack.ownerId))
      .slice(0, DISCOVER_PAGE);
    return { packs: await this.packs.summarize(packs, viewerId, { sort: false }) };
  }
}
