import { and, eq } from "drizzle-orm";

import { challengeEntry } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";
import { notify } from "@/lib/push/server";
import { describeEntries, challengeInfo } from "@/lib/social/challenges-server";
import { weekKey } from "@stickere/shared/social/growth";
import { newShareId } from "@/lib/social/packs-server";
import { ensureProfile, fail, friendIds, json, readJson, unauthorized } from "@/lib/social/server";
import { MAX_IMAGE_BODY_BYTES, parseImageUpload, type ImageUpload } from "@/lib/social/upload";

/**
 * Enters a sticker in this week's challenge. One entry a person a week: entering again replaces the last one (and
 * its votes). Friends see it; `visibility: "public"` adds it to the everyone view.
 */
export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  if (Number(request.headers.get("content-length") ?? 0) > MAX_IMAGE_BODY_BYTES) return fail("TOO_LARGE", 413);
  const body = await readJson<ImageUpload & { visibility: string }>(request);
  if (!body) return fail("INVALID_REQUEST", 400);
  const parsed = parseImageUpload(body);
  if ("error" in parsed) return fail(parsed.error, parsed.error === "TOO_LARGE" ? 413 : 400);

  const week = weekKey(new Date());
  const values = {
    id: newShareId(),
    week,
    authorId: user.id,
    name: parsed.name,
    mimeType: parsed.mimeType,
    width: parsed.width,
    height: parsed.height,
    image: Buffer.from(parsed.image),
    visibility: body.visibility === "public" ? ("public" as const) : ("friends" as const),
  };
  const { row, replaced } = await backupDb.transaction(async (tx) => {
    const [previous] = await tx
      .delete(challengeEntry)
      .where(and(eq(challengeEntry.week, week), eq(challengeEntry.authorId, user.id)))
      .returning({ id: challengeEntry.id });
    const [inserted] = await tx.insert(challengeEntry).values(values).returning();
    return { row: inserted, replaced: Boolean(previous) };
  });

  // Friends hear about a first entry only, not every change of mind.
  if (!replaced) {
    const me = await ensureProfile(user.id, user.name);
    await notify(await friendIds(user.id), {
      title: challengeInfo(week).title,
      body: `${user.name} (@${me.handle}) entered this week’s challenge. Go vote!`,
      url: "/challenge",
    });
  }
  const [entry] = await describeEntries([row], user.id);
  return json({ entry, replaced }, 201);
}
