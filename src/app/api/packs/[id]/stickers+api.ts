import { count, eq, max } from "drizzle-orm";

import { sharedPack, sharedSticker } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";
import { notify } from "@/lib/push/server";
import { MAX_SOUND_BYTES, MAX_SOUND_MS } from "@/lib/sound/format";
import {
  MAX_EMOJIS,
  MAX_SHARED_IMAGE_BYTES,
  MAX_SHARED_STICKERS,
  MAX_STICKER_NAME,
  SHARED_IMAGE_TYPES,
  imageMatchesType,
  isOggFile,
} from "@/lib/social/rules";
import { canAdd, canView, detail, findPack, newShareId } from "@/lib/social/packs-server";
import { ensureProfile, fail, json, notFound, readJson, unauthorized } from "@/lib/social/server";

/** Base64 doubles as a size check: it is a third bigger than the bytes, plus room for the rest of the JSON. */
const MAX_BODY_BYTES = Math.ceil(((MAX_SHARED_IMAGE_BYTES + MAX_SOUND_BYTES) * 4) / 3) + 64 * 1024;

type Upload = {
  name: string;
  emojis: string[];
  mimeType: string;
  width: number;
  height: number;
  /** Base64. */
  image: string;
  /** Base64 Ogg Opus, made by `/api/sound`. */
  sound: string;
  soundDurationMs: number;
  /** The shared sticker this one remixes, for the credit. */
  remixOf: string;
};

const decode = (value: unknown) => {
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) return null;
  return new Uint8Array(Buffer.from(value, "base64"));
};

/** Adds a sticker: the owner always, friends when the owner lets them. */
export async function POST(request: Request, { id }: Record<string, string>) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return fail("TOO_LARGE", 413);

  const pack = await findPack(id);
  if (!pack || !(await canView(pack, user.id))) return notFound();
  if (!(await canAdd(pack, user.id))) return fail("FORBIDDEN", 403);

  const body = await readJson<Upload>(request);
  if (!body) return fail("INVALID_REQUEST", 400);
  const name = typeof body.name === "string" ? body.name.trim().slice(0, MAX_STICKER_NAME) : "";
  const emojis = Array.isArray(body.emojis)
    ? body.emojis.filter((emoji): emoji is string => typeof emoji === "string" && emoji.length <= 16).slice(0, MAX_EMOJIS)
    : [];
  const mimeType = (SHARED_IMAGE_TYPES as readonly string[]).includes(body.mimeType ?? "") ? body.mimeType! : null;
  const width = Number(body.width);
  const height = Number(body.height);
  const image = decode(body.image);
  if (!mimeType || !image || !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    return fail("INVALID_STICKER", 400);
  }
  if (image.length > MAX_SHARED_IMAGE_BYTES) return fail("TOO_LARGE", 413);
  if (!imageMatchesType(image, mimeType)) return fail("INVALID_STICKER", 400);

  let sound: Uint8Array | null = null;
  let soundDurationMs: number | null = null;
  if (body.sound !== undefined && body.sound !== null) {
    sound = decode(body.sound);
    soundDurationMs = Number(body.soundDurationMs);
    if (!sound || !isOggFile(sound) || !Number.isInteger(soundDurationMs) || soundDurationMs <= 0) {
      return fail("INVALID_SOUND", 400);
    }
    if (sound.length > MAX_SOUND_BYTES || soundDurationMs > MAX_SOUND_MS) return fail("TOO_LARGE", 413);
  }

  // A remix credits the sticker it came from, if this person can see it.
  let remix: { id: string; authorId: string } | null = null;
  if (typeof body.remixOf === "string") {
    const [original] = await backupDb
      .select({ id: sharedSticker.id, authorId: sharedSticker.authorId, packId: sharedSticker.packId })
      .from(sharedSticker)
      .where(eq(sharedSticker.id, body.remixOf));
    const from = original ? await findPack(original.packId) : null;
    if (original && from && (await canView(from, user.id))) remix = original;
  }

  const [{ stickers, last }] = await backupDb
    .select({ stickers: count(), last: max(sharedSticker.position) })
    .from(sharedSticker)
    .where(eq(sharedSticker.packId, id));
  if (stickers >= MAX_SHARED_STICKERS) return fail("PACK_FULL", 409);

  const [row] = await backupDb
    .insert(sharedSticker)
    .values({
      id: newShareId(),
      packId: id,
      authorId: user.id,
      name: name || "Sticker",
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
  await backupDb.update(sharedPack).set({ updatedAt: new Date() }).where(eq(sharedPack.id, id));

  const me = await ensureProfile(user.id, user.name);
  if (pack.ownerId !== user.id) {
    await notify([pack.ownerId], {
      title: pack.name,
      body: `${user.name} (@${me.handle}) added a sticker to your pack.`,
      url: `/shared/${id}`,
    });
  }
  if (remix && remix.authorId !== user.id) {
    await notify([remix.authorId], {
      title: "Your sticker was remixed",
      body: `${user.name} (@${me.handle}) remixed your sticker in “${pack.name}”.`,
      url: `/shared/${id}`,
    });
  }

  const full = await detail((await findPack(id))!, user.id);
  return json({ sticker: full.stickers.find((sticker) => sticker.id === row.id), pack: full }, 201);
}
