import { Inject, Injectable } from "@nestjs/common";
import { and, eq, gt, inArray } from "drizzle-orm";

import { ApiError, invalidRequest, notFound } from "@/common/api-error";
import { parseImageUpload } from "@/common/image-upload";
import type { SessionUser } from "@/common/session-user";
import { newShareId } from "@/common/share-id";
import { BACKUP_DB, type Database } from "@/database/database.tokens";
import { dropCollect, stickerDrop } from "@/database/schema/backup";
import { PushService } from "@/modules/push/push.service";
import { FriendsGraphService } from "@/modules/social/friends-graph.service";
import { distanceMeters } from "@stickere/shared/geo";
import {
  DROP_COLLECT_RADIUS_M,
  DROP_LIFETIME_DAYS,
  MAX_ACTIVE_DROPS,
  isLatitude,
  isLongitude,
  type DropInfo,
} from "@stickere/shared/social/growth";

import type { DropStickerDto, LocationDto } from "./dto/drops.dto";

export type DropRow = typeof stickerDrop.$inferSelect;
type DropListRow = Omit<DropRow, "image">;

const dropColumns = {
  id: stickerDrop.id,
  authorId: stickerDrop.authorId,
  name: stickerDrop.name,
  mimeType: stickerDrop.mimeType,
  width: stickerDrop.width,
  height: stickerDrop.height,
  latitude: stickerDrop.latitude,
  longitude: stickerDrop.longitude,
  expiresAt: stickerDrop.expiresAt,
  createdAt: stickerDrop.createdAt,
};

/**
 * Sticker drops are for friends only: friends see where a drop is, and the picture opens for someone who collected
 * it there. Expired drops are treated as gone.
 */
@Injectable()
export class DropsService {
  constructor(
    @Inject(BACKUP_DB) private readonly backupDb: Database,
    private readonly graph: FriendsGraphService,
    private readonly push: PushService,
  ) {}

  /** A drop that hasn't expired. */
  async find(id: string) {
    const [drop] = await this.backupDb
      .select()
      .from(stickerDrop)
      .where(and(eq(stickerDrop.id, id), gt(stickerDrop.expiresAt, new Date())));
    return drop ?? null;
  }

  /** The author, or a friend of theirs who isn't blocked either way. */
  async canSee(drop: DropRow, viewerId: string) {
    if (drop.authorId === viewerId) return true;
    const [friends, blocked] = await Promise.all([this.graph.friendIds(viewerId), this.graph.blockedIds(viewerId)]);
    return friends.includes(drop.authorId) && !blocked.has(drop.authorId);
  }

  /** The drop when the viewer may see it, otherwise NOT_FOUND. */
  async findVisible(id: string, viewerId: string) {
    const drop = await this.find(id);
    if (!drop || !(await this.canSee(drop, viewerId))) throw notFound();
    return drop;
  }

  async hasCollected(dropId: string, userId: string) {
    const where = and(eq(dropCollect.dropId, dropId), eq(dropCollect.userId, userId));
    return (await this.backupDb.$count(dropCollect, where)) > 0;
  }

  async describe(rows: DropListRow[], viewerId: string): Promise<DropInfo[]> {
    if (rows.length === 0) return [];
    const [authors, collected] = await Promise.all([
      this.graph.people(rows.map((row) => row.authorId)),
      this.backupDb
        .select({ dropId: dropCollect.dropId })
        .from(dropCollect)
        .where(
          and(
            eq(dropCollect.userId, viewerId),
            inArray(
              dropCollect.dropId,
              rows.map((row) => row.id),
            ),
          ),
        ),
    ]);
    const mine = new Set(collected.map((row) => row.dropId));
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      author: authors.get(row.authorId) ?? { id: row.authorId, name: "Someone", handle: "" },
      isMine: row.authorId === viewerId,
      latitude: row.latitude,
      longitude: row.longitude,
      collected: mine.has(row.id),
      mimeType: row.mimeType,
      width: row.width,
      height: row.height,
      expiresAt: row.expiresAt.toISOString(),
    }));
  }

  /** The user's own live drops and their friends', newest first. */
  async list(viewerId: string) {
    const [friends, blocked] = await Promise.all([this.graph.friendIds(viewerId), this.graph.blockedIds(viewerId)]);
    const authors = [viewerId, ...friends.filter((id) => !blocked.has(id))];
    const rows = await this.backupDb
      .select(dropColumns)
      .from(stickerDrop)
      .where(and(inArray(stickerDrop.authorId, authors), gt(stickerDrop.expiresAt, new Date())))
      .limit(300);
    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return { drops: await this.describe(rows, viewerId) };
  }

  /** Leaves a sticker where the user is, for friends to collect there. Gone after 30 days. */
  async create(user: SessionUser, body: DropStickerDto) {
    if (!body) throw invalidRequest();
    const { latitude, longitude } = body;
    if (!isLatitude(latitude) || !isLongitude(longitude)) throw new ApiError("INVALID_LOCATION", 400);
    const parsed = parseImageUpload(body);
    if ("error" in parsed) throw new ApiError(parsed.error, parsed.error === "TOO_LARGE" ? 413 : 400);

    const active = await this.backupDb.$count(
      stickerDrop,
      and(eq(stickerDrop.authorId, user.id), gt(stickerDrop.expiresAt, new Date())),
    );
    if (active >= MAX_ACTIVE_DROPS) throw new ApiError("TOO_MANY_DROPS", 409);

    const [row] = await this.backupDb
      .insert(stickerDrop)
      .values({
        id: newShareId(),
        authorId: user.id,
        name: parsed.name,
        mimeType: parsed.mimeType,
        width: parsed.width,
        height: parsed.height,
        image: Buffer.from(parsed.image),
        latitude,
        longitude,
        expiresAt: new Date(Date.now() + DROP_LIFETIME_DAYS * 24 * 60 * 60 * 1000),
      })
      .returning();

    const me = await this.graph.ensureProfile(user.id, user.name);
    await this.push.notify(await this.graph.friendIds(user.id), {
      title: "A sticker is waiting",
      body: `${user.name} (@${me.handle}) left a sticker on the map. Go find it!`,
      url: "/map",
    });
    const [drop] = await this.describe([row], user.id);
    return { drop };
  }

  /** Picks the user's own drop back up. Friends who already collected it keep their copy. */
  async remove(user: SessionUser, id: string) {
    const drop = await this.find(id);
    if (!drop || drop.authorId !== user.id) throw notFound();
    await this.backupDb.delete(stickerDrop).where(eq(stickerDrop.id, id));
    return { ok: true };
  }

  /** Collects a friend's drop when the user is close enough to it; the picture then opens for them. */
  async collect(user: SessionUser, id: string, body: LocationDto) {
    const drop = await this.findVisible(id, user.id);
    if (drop.authorId === user.id) throw new ApiError("OWN_DROP", 400);
    const latitude = body?.latitude;
    const longitude = body?.longitude;
    if (!isLatitude(latitude) || !isLongitude(longitude)) throw new ApiError("INVALID_LOCATION", 400);
    const distance = distanceMeters(
      { latitude, longitude },
      { latitude: drop.latitude, longitude: drop.longitude },
    );
    if (distance > DROP_COLLECT_RADIUS_M) throw new ApiError("TOO_FAR", 403, { distance: Math.round(distance) });

    if (!(await this.hasCollected(id, user.id))) {
      await this.backupDb.insert(dropCollect).values({ dropId: id, userId: user.id }).onConflictDoNothing();
      const me = await this.graph.ensureProfile(user.id, user.name);
      await this.push.notify([drop.authorId], {
        title: "Sticker found",
        body: `${user.name} (@${me.handle}) found the sticker you left.`,
        url: "/map",
      });
    }
    const [info] = await this.describe([drop], user.id);
    return { drop: info };
  }

  /** A drop's picture: for its author, and for friends who collected it. */
  async image(user: SessionUser, id: string) {
    const drop = await this.findVisible(id, user.id);
    if (drop.authorId !== user.id && !(await this.hasCollected(id, user.id))) throw notFound();
    return drop;
  }
}
