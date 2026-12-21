import { count, eq, max } from "drizzle-orm";

import { sharedPack, sharedSticker } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";
import { notify } from "@/lib/push/server";
import { MAX_SOUND_BYTES, MAX_SOUND_MS } from "@stickere/shared/sound/format";
import { MAX_EMOJIS, MAX_SHARED_IMAGE_BYTES, MAX_SHARED_STICKERS, isOggFile } from "@stickere/shared/social/rules";
import { canAdd, canView, detail, findPack, newShareId } from "@/lib/social/packs-server";
import { ensureProfile, fail, json, notFound, readJson, unauthorized } from "@/lib/social/server";
import { decodeBase64, parseImageUpload } from "@/lib/social/upload";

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
  const emojis = Array.isArray(body.emojis)
    ? body.emojis.filter((emoji): emoji is string => typeof emoji === "string" && emoji.length <= 16).slice(0, MAX_EMOJIS)
    : [];
  const parsed = parseImageUpload(body);
  if ("error" in parsed) return fail(parsed.error, parsed.error === "TOO_LARGE" ? 413 : 400);
  const { name, mimeType, width, height, image } = parsed;

  let sound: Uint8Array | null = null;
  let soundDurationMs: number | null = null;
  if (body.sound !== undefined && body.sound !== null) {
    sound = decodeBase64(body.sound);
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
