import { eq, inArray, max } from "drizzle-orm";
import { normalizeTag } from "@/lib/tags";

import { db } from "@/db";
import {
  packs,
  stickerTags,
  stickers,
  tags,
  suggestionAssets,
  type Sticker,
} from "@/db/schema";
import { syncGeofences } from "@/lib/geofence";
import type { StickerLocation } from "@/lib/location";
import { saveStickerSound } from "@/lib/sound/sticker-sound";
import { deleteStickerImage, saveStickerImage } from "@/lib/sticker-storage";

// Writes are sync (expo-sqlite driver) and explicit about related rows instead
// of relying on foreign key cascades (which are enforced, see `enforceForeignKeys`). Every sticker change also touches its
// pack's `updatedAt`: the packs list reads sticker counts and covers through
// subqueries, so this is what makes that live query refresh.

type UpdatePackInput = {
  id: number;
  name: string;
  author?: string;
  description?: string;
  /** Stored path of the cover image, or null for none. */
  coverPath: string | null;
};

export function updatePack({
  id,
  name,
  author,
  description,
  coverPath,
}: UpdatePackInput) {
  db.update(packs)
    .set({
      name: name.trim(),
      author: author?.trim() || null,
      description: description?.trim() || null,
      coverPath,
      updatedAt: new Date(),
    })
    .where(eq(packs.id, id))
    .run();
}

type NewPackInput = {
  name: string;
  author?: string;
  description?: string;
  coverPath?: string | null;
};

export function createPack({
  name,
  author,
  description,
  coverPath,
}: NewPackInput) {
  // New packs go to the end; the order only changes when the user reorders.
  const last = db
    .select({ position: max(packs.position) })
    .from(packs)
    .get();

  return db
    .insert(packs)
    .values({
      position: (last?.position ?? -1) + 1,
      name: name.trim(),
      author: author?.trim() || null,
      description: description?.trim() || null,
      coverPath: coverPath ?? null,
    })
    .returning()
    .get();
}

type NewStickerInput = {
  packId: number;
  name: string;
  /** Temporary file picked by the user; it is copied into permanent storage. */
  sourceUri: string;
  width: number;
  height: number;
  mimeType: string;
  emojis?: string[];
  tags?: string[];
  /** Caption or story about the memory behind the sticker. */
  story?: string;
  location?: StickerLocation;
  /** Library photo this sticker was made from, so it is not suggested again. */
  sourceAssetId?: string;
  /** Encoded sound (`encodeSound`) that plays when the sticker is tapped in WhatsApp. */
  sound?: StickerSoundInput;
  /** Saved or remixed from a friend's shared pack: who to credit. */
  credit?: StickerCredit;
};

export type StickerCredit = { remixOfId: string; handle: string };

/** A sound from `encodeSound`: an Opus file in the cache and its length. It is copied into permanent storage. */
type StickerSoundInput = { uri: string; durationMs: number };

export async function createSticker(input: NewStickerInput) {
  const saved = await saveStickerImage(input.sourceUri);
  const { path } = saved;
  const image = {
    mimeType: input.mimeType,
    width: input.width,
    height: input.height,
    ...saved.compacted,
  };

  const soundPath = input.sound ? saveStickerSound(input.sound.uri) : null;
  let created: Sticker;
  try {
    created = db.transaction((tx) => {
      requirePack(tx, input.packId);
      const last = tx
        .select({ position: max(stickers.position) })
        .from(stickers)
        .where(eq(stickers.packId, input.packId))
        .get();

      const sticker = tx
        .insert(stickers)
        .values({
          packId: input.packId,
          name: input.name.trim(),
          path,
          mimeType: image.mimeType,
          width: image.width,
          height: image.height,
          emojis: input.emojis ?? [],
          story: input.story?.trim() || null,
          isAnimated: image.mimeType === "image/gif",
          soundPath,
          soundDurationMs: input.sound?.durationMs ?? null,
          remixOfId: input.credit?.remixOfId ?? null,
          creditHandle: input.credit?.handle ?? null,
          position: (last?.position ?? -1) + 1,
          ...input.location,
        })
        .returning()
        .get();

      setStickerTags(tx, sticker.id, input.tags ?? []);
      if (input.sourceAssetId) markAsset(tx, input.sourceAssetId, "used");
      touchPack(tx, input.packId);
      return sticker;
    });
  } catch (error) {
    deleteStickerImage(path);
    if (soundPath) deleteStickerImage(soundPath);
    throw error;
  }

  if (input.location) void syncGeofences();
  return created;
}

type UpdateStickerInput = {
  id: number;
  packId: number;
  name: string;
  emojis: string[];
  tags: string[];
  story: string;
  location: StickerLocation | null;
  /** Set when the image was edited; replaces the stored file. */
  image?: {
    sourceUri: string;
    width: number;
    height: number;
    mimeType: string;
  };
  /** A new sound, `null` to remove the sticker's sound, or left out to keep it. */
  sound?: StickerSoundInput | null;
};

export async function updateSticker(input: UpdateStickerInput) {
  const current = db
    .select()
    .from(stickers)
    .where(eq(stickers.id, input.id))
    .get();
  if (!current) throw new Error("This sticker no longer exists.");

  const saved = input.image
    ? await saveStickerImage(input.image.sourceUri)
    : undefined;
  const path = saved?.path ?? current.path;
  const image = input.image && { ...input.image, ...saved?.compacted };
  const soundPath =
    input.sound === undefined
      ? current.soundPath
      : input.sound && saveStickerSound(input.sound.uri);
  const soundChanged = soundPath !== current.soundPath;

  try {
    db.transaction((tx) => {
      requirePack(tx, input.packId);
      let position = current.position;
      if (input.packId !== current.packId) {
        const last = tx
          .select({ position: max(stickers.position) })
          .from(stickers)
          .where(eq(stickers.packId, input.packId))
          .get();
        position = (last?.position ?? -1) + 1;
      }

      tx.update(stickers)
        .set({
          packId: input.packId,
          name: input.name.trim(),
          emojis: input.emojis,
          story: input.story.trim() || null,
          path,
          position,
          ...(image && {
            mimeType: image.mimeType,
            width: image.width,
            height: image.height,
            isAnimated: image.mimeType === "image/gif",
          }),
          ...(soundChanged && {
            soundPath,
            soundDurationMs: input.sound?.durationMs ?? null,
          }),
          latitude: input.location?.latitude ?? null,
          longitude: input.location?.longitude ?? null,
          radiusMeters: input.location?.radiusMeters ?? null,
          placeName: input.location?.placeName ?? null,
          locality: input.location?.locality ?? null,
          country: input.location?.country ?? null,
          // A shared sticker never changes on the server: a new picture, sound or name (or a move to another pack)
          // is sent again on the next pack update, and the old copy is removed then.
          ...((input.image || soundChanged || input.packId !== current.packId || input.name.trim() !== current.name) && {
            sharedId: null,
          }),
        })
        .where(eq(stickers.id, input.id))
        .run();

      setStickerTags(tx, input.id, input.tags);
      touchPack(tx, input.packId);
      if (current.packId !== null && current.packId !== input.packId) {
        touchPack(tx, current.packId);
      }
    });
  } catch (error) {
    if (input.image) deleteStickerImage(path);
    if (soundChanged && soundPath) deleteStickerImage(soundPath);
    throw error;
  }

  if (input.image) deleteStickerImage(current.path);
  if (soundChanged && current.soundPath) deleteStickerImage(current.soundPath);
  // Reminders only depend on where stickers are and which pack they are in.
  const moved =
    current.packId !== input.packId ||
    current.latitude !== (input.location?.latitude ?? null) ||
    current.longitude !== (input.location?.longitude ?? null) ||
    current.radiusMeters !== (input.location?.radiusMeters ?? null);
  if (moved) void syncGeofences();
}

/** Saves a new pack order: `ids` lists every pack, first to last. */
export function reorderPacks(ids: number[]) {
  db.transaction((tx) => {
    ids.forEach((id, position) => {
      tx.update(packs).set({ position }).where(eq(packs.id, id)).run();
    });
  });
}

/** Saves a new sticker order inside a pack (the first sticker is the pack's cover). */
export function reorderStickers(packId: number, ids: number[]) {
  db.transaction((tx) => {
    ids.forEach((id, position) => {
      tx.update(stickers).set({ position }).where(eq(stickers.id, id)).run();
    });
    touchPack(tx, packId);
  });
}

export function setPackLocked(packId: number, locked: boolean) {
  db.update(packs)
    .set({ isLocked: locked, updatedAt: new Date() })
    .where(eq(packs.id, packId))
    .run();
  // Locked packs are left out of the arrival reminders.
  void syncGeofences();
}

export function deleteSticker(
  sticker: Pick<Sticker, "id" | "path" | "packId"> &
    Partial<Pick<Sticker, "soundPath">>,
) {
  db.transaction((tx) => {
    tx.delete(stickerTags).where(eq(stickerTags.stickerId, sticker.id)).run();
    tx.delete(stickers).where(eq(stickers.id, sticker.id)).run();
    if (sticker.packId !== null) touchPack(tx, sticker.packId);
  });
  deleteStickerImage(sticker.path);
  if (sticker.soundPath) deleteStickerImage(sticker.soundPath);
  void syncGeofences();
}

/** Deletes a pack together with its stickers and their image files. */
export function deletePack(packId: number) {
  const cover = db
    .select({ path: packs.coverPath })
    .from(packs)
    .where(eq(packs.id, packId))
    .get();
  const owned = db
    .select({
      id: stickers.id,
      path: stickers.path,
      soundPath: stickers.soundPath,
    })
    .from(stickers)
    .where(eq(stickers.packId, packId))
    .all();
  const ids = owned.map((sticker) => sticker.id);

  db.transaction((tx) => {
    if (ids.length > 0) {
      tx.delete(stickerTags).where(inArray(stickerTags.stickerId, ids)).run();
      tx.delete(stickers).where(inArray(stickers.id, ids)).run();
    }
    tx.delete(packs).where(eq(packs.id, packId)).run();
  });

  for (const sticker of owned) {
    deleteStickerImage(sticker.path);
    if (sticker.soundPath) deleteStickerImage(sticker.soundPath);
  }
  if (cover?.path) deleteStickerImage(cover.path);
  void syncGeofences();
}

/** Hides a library photo from future suggestions. */
export function dismissAsset(assetId: string) {
  markAsset(db, assetId, "dismissed");
}

function markAsset(
  executor: Pick<typeof db, "insert">,
  assetId: string,
  status: "used" | "dismissed",
) {
  executor
    .insert(suggestionAssets)
    .values({ assetId, status })
    .onConflictDoUpdate({ target: suggestionAssets.assetId, set: { status } })
    .run();
}

/** Replaces a sticker's tags; tags are shared, so unknown names are created first. */
function setStickerTags(tx: Tx, stickerId: number, names: string[]) {
  const wanted = [...new Set(names.map(normalizeTag).filter(Boolean))];

  tx.delete(stickerTags).where(eq(stickerTags.stickerId, stickerId)).run();
  if (wanted.length === 0) return;

  tx.insert(tags)
    .values(wanted.map((name) => ({ name })))
    .onConflictDoNothing()
    .run();
  const rows = tx
    .select({ id: tags.id })
    .from(tags)
    .where(inArray(tags.name, wanted))
    .all();
  tx.insert(stickerTags)
    .values(rows.map((row) => ({ stickerId, tagId: row.id })))
    .run();
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Refuses to write a sticker into a pack that was deleted (or never existed) meanwhile. */
function requirePack(tx: Tx, packId: number) {
  const pack = tx
    .select({ id: packs.id })
    .from(packs)
    .where(eq(packs.id, packId))
    .get();
  if (!pack) throw new Error("This pack no longer exists.");
}

function touchPack(tx: Tx, packId: number) {
  tx.update(packs)
    .set({ updatedAt: new Date() })
    .where(eq(packs.id, packId))
    .run();
}

/** Links a pack to its shared copy on the server, or unlinks it (and its stickers) when sharing stops. */
export function setPackShared(packId: number, sharedId: string | null) {
  db.transaction((tx) => {
    tx.update(packs).set({ sharedId }).where(eq(packs.id, packId)).run();
    if (sharedId === null) {
      tx.update(stickers).set({ sharedId: null }).where(eq(stickers.packId, packId)).run();
    }
  });
}

/** Remembers which shared sticker a local sticker was uploaded as. */
export function setStickerShared(stickerId: number, sharedId: string | null) {
  db.update(stickers).set({ sharedId }).where(eq(stickers.id, stickerId)).run();
}
