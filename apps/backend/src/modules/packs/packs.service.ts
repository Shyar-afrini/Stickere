import { Inject, Injectable } from "@nestjs/common";
import { and, asc, count, eq, inArray, max } from "drizzle-orm";

import { ApiError, notFound } from "@/common/api-error";
import { decodeBase64, parseImageUpload } from "@/common/image-upload";
import type { SessionUser } from "@/common/session-user";
import { newShareId } from "@/common/share-id";
import { BACKUP_DB, type Database } from "@/database/database.tokens";
import { packSave, sharedPack, sharedSticker } from "@/database/schema/backup";
import { PushService } from "@/modules/push/push.service";
import { FriendsGraphService } from "@/modules/social/friends-graph.service";
import { MAX_SOUND_BYTES, MAX_SOUND_MS, SOUND_MIME_TYPE } from "@stickere/shared/sound/format";
import {
  MAX_EMOJIS,
  MAX_PACK_NAME,
  MAX_SHARED_IMAGE_BYTES,
  MAX_SHARED_PACKS,
  MAX_SHARED_STICKERS,
  isOggFile,
  type SharedPackDetail,
  type SharedPackSummary,
  type SharedStickerInfo,
} from "@stickere/shared/social/rules";

import type { AddStickerDto, PackSettingsDto } from "./dto/packs.dto";

export type PackRow = typeof sharedPack.$inferSelect;

/** Base64 doubles as a size check: it is a third bigger than the bytes, plus room for the rest of the JSON. */
export const MAX_STICKER_BODY_BYTES = Math.ceil(((MAX_SHARED_IMAGE_BYTES + MAX_SOUND_BYTES) * 4) / 3) + 64 * 1024;

const stickerColumns = {
  id: sharedSticker.id,
  name: sharedSticker.name,
  emojis: sharedSticker.emojis,
  mimeType: sharedSticker.mimeType,
  width: sharedSticker.width,
  height: sharedSticker.height,
  soundDurationMs: sharedSticker.soundDurationMs,
  authorId: sharedSticker.authorId,
  remixOfAuthorId: sharedSticker.remixOfAuthorId,
  position: sharedSticker.position,
  createdAt: sharedSticker.createdAt,
};

/** One sticker file to send: its bytes, type, and whether anyone may cache it. */
export type StickerFile = { data: Uint8Array; mimeType: string; isPublic: boolean };

/**
 * Shared packs: friends only by default, optionally anyone with the link, optionally open to friends' stickers.
 * Decides who may see and add to a pack, and how packs look in the API.
 */
@Injectable()
export class PacksService {
  constructor(
    @Inject(BACKUP_DB) private readonly backupDb: Database,
    private readonly graph: FriendsGraphService,
    private readonly push: PushService,
  ) {}

  /**
   * Whether `viewerId` (null when signed out) may see the pack: its owner, the owner's friends, or for a public pack
   * anyone with the link. Blocks, and hiding after reports, win over everything.
   */
  async canView(pack: PackRow, viewerId: string | null) {
    if (viewerId === pack.ownerId) return true;
    // Hidden after reports: only the owner sees it until it is reviewed.
    if (pack.hidden) return false;
    if (viewerId && (await this.graph.isBlocked(viewerId, pack.ownerId))) return false;
    if (pack.visibility === "public") return true;
    return viewerId !== null && (await this.graph.areFriends(viewerId, pack.ownerId));
  }

  async canAdd(pack: PackRow, viewerId: string | null) {
    if (!viewerId) return false;
    if (viewerId === pack.ownerId) return true;
    return (
      pack.friendsCanAdd &&
      (await this.graph.areFriends(viewerId, pack.ownerId)) &&
      !(await this.graph.isBlocked(viewerId, pack.ownerId))
    );
  }

  async find(id: string) {
    const [pack] = await this.backupDb.select().from(sharedPack).where(eq(sharedPack.id, id));
    return pack ?? null;
  }

  /** The pack when the viewer may see it. Otherwise it answers exactly like a pack that doesn't exist. */
  async findVisible(id: string, viewerId: string | null) {
    const pack = await this.find(id);
    if (!pack || !(await this.canView(pack, viewerId))) throw notFound();
    return pack;
  }

  /** Packs this user shared, then their friends' packs, newest change first. */
  async packsFor(userId: string): Promise<SharedPackSummary[]> {
    const friends = await this.graph.friendIds(userId);
    const packs = await this.backupDb
      .select()
      .from(sharedPack)
      .where(inArray(sharedPack.ownerId, [userId, ...friends]));
    return this.summarize(
      packs.filter((pack) => pack.ownerId === userId || !pack.hidden),
      userId,
    );
  }

  async summarize(
    packs: PackRow[],
    viewerId: string | null,
    { sort = true }: { sort?: boolean } = {},
  ): Promise<SharedPackSummary[]> {
    if (packs.length === 0) return [];
    const ids = packs.map((pack) => pack.id);
    const counts = await this.backupDb
      .select({ packId: sharedSticker.packId, stickers: count() })
      .from(sharedSticker)
      .where(inArray(sharedSticker.packId, ids))
      .groupBy(sharedSticker.packId);
    const firsts = await this.backupDb
      .selectDistinctOn([sharedSticker.packId], { packId: sharedSticker.packId, id: sharedSticker.id })
      .from(sharedSticker)
      .where(inArray(sharedSticker.packId, ids))
      .orderBy(sharedSticker.packId, asc(sharedSticker.position), asc(sharedSticker.createdAt));
    const owners = await this.graph.people(packs.map((pack) => pack.ownerId));
    const countOf = new Map(counts.map((row) => [row.packId, row.stickers]));
    const coverOf = new Map(firsts.map((row) => [row.packId, row.id]));

    const summaries = packs.map((pack) => ({
      id: pack.id,
      name: pack.name,
      visibility: pack.visibility,
      friendsCanAdd: pack.friendsCanAdd,
      listed: pack.listed,
      hidden: pack.hidden,
      saveCount: pack.saveCount,
      owner: owners.get(pack.ownerId) ?? { id: pack.ownerId, name: "Someone", handle: "" },
      isMine: pack.ownerId === viewerId,
      stickerCount: countOf.get(pack.id) ?? 0,
      coverStickerId: coverOf.get(pack.id) ?? null,
      updatedAt: pack.updatedAt.toISOString(),
    }));
    return sort ? summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) : summaries;
  }

  /** One pack with its stickers (no file bytes). */
  async detail(pack: PackRow, viewerId: string | null): Promise<SharedPackDetail> {
    const [summary] = await this.summarize([pack], viewerId);
    const rows = await this.backupDb
      .select(stickerColumns)
      .from(sharedSticker)
      .where(eq(sharedSticker.packId, pack.id))
      .orderBy(asc(sharedSticker.position), asc(sharedSticker.createdAt));
    const known = await this.graph.people(
      rows.flatMap((row) => (row.remixOfAuthorId ? [row.authorId, row.remixOfAuthorId] : [row.authorId])),
    );
    const someone = (id: string) => known.get(id) ?? { id, name: "Someone", handle: "" };
    const stickers: SharedStickerInfo[] = rows.map((row) => ({
      id: row.id,
      name: row.name,
      emojis: row.emojis,
      mimeType: row.mimeType,
      width: row.width,
      height: row.height,
      soundDurationMs: row.soundDurationMs,
      author: someone(row.authorId),
      remixOf: row.remixOfAuthorId ? someone(row.remixOfAuthorId) : null,
      position: row.position,
      createdAt: row.createdAt.toISOString(),
    }));
    return { ...summary, canAdd: await this.canAdd(pack, viewerId), stickers };
  }

  /** Shares a new, empty pack: stickers are added one by one. Friends only by default. */
  async create(user: SessionUser, body: PackSettingsDto) {
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name || name.length > MAX_PACK_NAME) throw new ApiError("INVALID_NAME", 400);

    const [{ owned }] = await this.backupDb
      .select({ owned: count() })
      .from(sharedPack)
      .where(eq(sharedPack.ownerId, user.id));
    if (owned >= MAX_SHARED_PACKS) throw new ApiError("TOO_MANY_PACKS", 409);

    const visibility = body?.visibility === "public" ? "public" : "friends";
    const [pack] = await this.backupDb
      .insert(sharedPack)
      .values({
        id: newShareId(),
        ownerId: user.id,
        name,
        visibility,
        friendsCanAdd: body?.friendsCanAdd === true,
        // Discover only lists public packs.
        listed: visibility === "public" && body?.listed === true,
      })
      .returning();
    return { pack: await this.detail(pack, user.id) };
  }

  /** The owner renames it, or changes who sees it, whether friends can add, and whether it is in Discover. */
  async update(user: SessionUser, id: string, body: PackSettingsDto) {
    const pack = await this.find(id);
    if (!pack || pack.ownerId !== user.id) throw notFound();
    if (!body) throw new ApiError("INVALID_REQUEST", 400);

    const changes: Partial<typeof sharedPack.$inferInsert> = { updatedAt: new Date() };
    if (body.name !== undefined) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name || name.length > MAX_PACK_NAME) throw new ApiError("INVALID_NAME", 400);
      changes.name = name;
    }
    if (body.visibility !== undefined) {
      if (body.visibility !== "friends" && body.visibility !== "public") throw new ApiError("INVALID_REQUEST", 400);
      changes.visibility = body.visibility;
    }
    if (body.friendsCanAdd !== undefined) changes.friendsCanAdd = body.friendsCanAdd === true;
    if (body.listed !== undefined) changes.listed = body.listed === true;
    // Discover only lists public packs: going back to friends only takes it out.
    if ((changes.visibility ?? pack.visibility) === "friends") changes.listed = false;

    const [updated] = await this.backupDb.update(sharedPack).set(changes).where(eq(sharedPack.id, id)).returning();
    return { pack: await this.detail(updated, user.id) };
  }

  /** Stops sharing: the pack and every sticker in it leave the server. Copies people saved stay on their phones. */
  async remove(user: SessionUser, id: string) {
    const pack = await this.find(id);
    if (!pack || pack.ownerId !== user.id) throw notFound();
    await this.backupDb.delete(sharedPack).where(eq(sharedPack.id, id));
    return { ok: true };
  }

  /** Counts that the user saved this pack to their phone (once per person; not the owner), for Discover's order. */
  async save(user: SessionUser, id: string) {
    const pack = await this.findVisible(id, user.id);
    if (pack.ownerId === user.id) return { saveCount: pack.saveCount };
    await this.backupDb.insert(packSave).values({ packId: id, userId: user.id }).onConflictDoNothing();
    const saveCount = await this.backupDb.$count(packSave, eq(packSave.packId, id));
    await this.backupDb.update(sharedPack).set({ saveCount }).where(eq(sharedPack.id, id));
    return { saveCount };
  }

  /** Adds a sticker: the owner always, friends when the owner lets them. */
  async addSticker(user: SessionUser, id: string, body: AddStickerDto) {
    const pack = await this.findVisible(id, user.id);
    if (!(await this.canAdd(pack, user.id))) throw new ApiError("FORBIDDEN", 403);
    if (!body) throw new ApiError("INVALID_REQUEST", 400);

    const emojis = Array.isArray(body.emojis)
      ? body.emojis
          .filter((emoji): emoji is string => typeof emoji === "string" && emoji.length <= 16)
          .slice(0, MAX_EMOJIS)
      : [];
    const parsed = parseImageUpload(body);
    if ("error" in parsed) throw new ApiError(parsed.error, parsed.error === "TOO_LARGE" ? 413 : 400);
    const { name, mimeType, width, height, image } = parsed;

    let sound: Uint8Array | null = null;
    let soundDurationMs: number | null = null;
    if (body.sound !== undefined && body.sound !== null) {
      sound = decodeBase64(body.sound);
      soundDurationMs = Number(body.soundDurationMs);
      if (!sound || !isOggFile(sound) || !Number.isInteger(soundDurationMs) || soundDurationMs <= 0) {
        throw new ApiError("INVALID_SOUND", 400);
      }
      if (sound.length > MAX_SOUND_BYTES || soundDurationMs > MAX_SOUND_MS) throw new ApiError("TOO_LARGE", 413);
    }

    // A remix credits the sticker it came from, if this person can see it.
    let remix: { id: string; authorId: string } | null = null;
    if (typeof body.remixOf === "string") {
      const [original] = await this.backupDb
        .select({ id: sharedSticker.id, authorId: sharedSticker.authorId, packId: sharedSticker.packId })
        .from(sharedSticker)
        .where(eq(sharedSticker.id, body.remixOf));
      const from = original ? await this.find(original.packId) : null;
      if (original && from && (await this.canView(from, user.id))) remix = original;
    }

    const [{ stickers, last }] = await this.backupDb
      .select({ stickers: count(), last: max(sharedSticker.position) })
      .from(sharedSticker)
      .where(eq(sharedSticker.packId, id));
    if (stickers >= MAX_SHARED_STICKERS) throw new ApiError("PACK_FULL", 409);

    const [row] = await this.backupDb
      .insert(sharedSticker)
      .values({
        id: newShareId(),
        packId: id,
        authorId: user.id,
        name,
        emojis,
        mimeType,
        width,
        height,
        image: Buffer.from(image),
        sound: sound ? Buffer.from(sound) : null,
        soundDurationMs,
        remixOfId: remix?.id ?? null,
        remixOfAuthorId: remix?.authorId ?? null,
        position: (last ?? -1) + 1,
      })
      .returning({ id: sharedSticker.id });
    await this.backupDb.update(sharedPack).set({ updatedAt: new Date() }).where(eq(sharedPack.id, id));

    const me = await this.graph.ensureProfile(user.id, user.name);
    if (pack.ownerId !== user.id) {
      await this.push.notify([pack.ownerId], {
        title: pack.name,
        body: `${user.name} (@${me.handle}) added a sticker to your pack.`,
        url: `/shared/${id}`,
      });
    }
    if (remix && remix.authorId !== user.id) {
      await this.push.notify([remix.authorId], {
        title: "Your sticker was remixed",
        body: `${user.name} (@${me.handle}) remixed your sticker in “${pack.name}”.`,
        url: `/shared/${id}`,
      });
    }

    const full = await this.detail((await this.find(id))!, user.id);
    return { sticker: full.stickers.find((sticker) => sticker.id === row.id), pack: full };
  }

  /** Removes a sticker: the pack's owner can remove any, a friend only the ones they added. */
  async removeSticker(user: SessionUser, id: string, stickerId: string) {
    const pack = await this.find(id);
    if (!pack) throw notFound();
    const where = and(eq(sharedSticker.id, stickerId), eq(sharedSticker.packId, id));
    const [sticker] = await this.backupDb.select({ authorId: sharedSticker.authorId }).from(sharedSticker).where(where);
    if (!sticker || (pack.ownerId !== user.id && sticker.authorId !== user.id)) throw notFound();
    await this.backupDb.delete(sharedSticker).where(where);
    return { ok: true };
  }

  /** One shared sticker's image or sound, for whoever can see its pack. */
  async stickerFile(viewerId: string | null, id: string, stickerId: string, kind: "image" | "sound"): Promise<StickerFile> {
    const pack = await this.findVisible(id, viewerId);
    const [row] = await this.backupDb
      .select({ image: sharedSticker.image, sound: sharedSticker.sound, mimeType: sharedSticker.mimeType })
      .from(sharedSticker)
      .where(and(eq(sharedSticker.id, stickerId), eq(sharedSticker.packId, id)));
    const data = kind === "image" ? row?.image : row?.sound;
    if (!row || !data) throw notFound();
    return {
      data: new Uint8Array(data),
      mimeType: kind === "image" ? row.mimeType : SOUND_MIME_TYPE,
      isPublic: pack.visibility === "public",
    };
  }
}
