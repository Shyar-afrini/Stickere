import { and, eq, gt } from "drizzle-orm";

import { stickerDrop } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";
import { notify } from "@/lib/push/server";
import { describeDrops, dropsFor } from "@/lib/social/drops-server";
import { DROP_LIFETIME_DAYS, MAX_ACTIVE_DROPS, isLatitude, isLongitude } from "@stickere/shared/social/growth";
import { newShareId } from "@/lib/social/packs-server";
import { ensureProfile, fail, friendIds, json, readJson, unauthorized } from "@/lib/social/server";
import { MAX_IMAGE_BODY_BYTES, parseImageUpload, type ImageUpload } from "@/lib/social/upload";

/** The user's own drops and their friends' (where they are; pictures open once collected). */
export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  return json({ drops: await dropsFor(user.id) });
}

/** Leaves a sticker where the user is, for friends to collect there. Gone after 30 days. */
export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  if (Number(request.headers.get("content-length") ?? 0) > MAX_IMAGE_BODY_BYTES) return fail("TOO_LARGE", 413);
  const body = await readJson<ImageUpload & { latitude: number; longitude: number }>(request);
  if (!body) return fail("INVALID_REQUEST", 400);
  if (!isLatitude(body.latitude) || !isLongitude(body.longitude)) return fail("INVALID_LOCATION", 400);
  const parsed = parseImageUpload(body);
  if ("error" in parsed) return fail(parsed.error, parsed.error === "TOO_LARGE" ? 413 : 400);

  const active = await backupDb.$count(
    stickerDrop,
    and(eq(stickerDrop.authorId, user.id), gt(stickerDrop.expiresAt, new Date())),
  );
  if (active >= MAX_ACTIVE_DROPS) return fail("TOO_MANY_DROPS", 409);

  const [row] = await backupDb
    .insert(stickerDrop)
    .values({
      id: newShareId(),
      authorId: user.id,
      name: parsed.name,
      mimeType: parsed.mimeType,
      width: parsed.width,
      height: parsed.height,
      image: Buffer.from(parsed.image),
      latitude: body.latitude,
      longitude: body.longitude,
      expiresAt: new Date(Date.now() + DROP_LIFETIME_DAYS * 24 * 60 * 60 * 1000),
    })
    .returning();

  const me = await ensureProfile(user.id, user.name);
  await notify(await friendIds(user.id), {
    title: "A sticker is waiting",
    body: `${user.name} (@${me.handle}) left a sticker on the map. Go find it!`,
    url: "/map",
  });
  const [drop] = await describeDrops([row], user.id);
  return json({ drop }, 201);
}
