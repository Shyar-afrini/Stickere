import { dropCollect } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";
import { distanceMeters } from "@stickere/shared/geo";
import { notify } from "@/lib/push/server";
import { canSeeDrop, describeDrops, findDrop, hasCollected } from "@/lib/social/drops-server";
import { DROP_COLLECT_RADIUS_M, isLatitude, isLongitude } from "@stickere/shared/social/growth";
import { ensureProfile, fail, json, notFound, readJson, unauthorized } from "@/lib/social/server";

/** Collects a friend's drop when the user is close enough to it; the picture then opens for them. */
export async function POST(request: Request, { id }: Record<string, string>) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const drop = await findDrop(id);
  if (!drop || !(await canSeeDrop(drop, user.id))) return notFound();
  if (drop.authorId === user.id) return fail("OWN_DROP", 400);
  const body = await readJson<{ latitude: number; longitude: number }>(request);
  if (!isLatitude(body?.latitude) || !isLongitude(body?.longitude)) return fail("INVALID_LOCATION", 400);
  const distance = distanceMeters(
    { latitude: body.latitude, longitude: body.longitude },
    { latitude: drop.latitude, longitude: drop.longitude },
  );
  if (distance > DROP_COLLECT_RADIUS_M) return json({ error: "TOO_FAR", distance: Math.round(distance) }, 403);

  if (!(await hasCollected(id, user.id))) {
    await backupDb.insert(dropCollect).values({ dropId: id, userId: user.id }).onConflictDoNothing();
    const me = await ensureProfile(user.id, user.name);
    await notify([drop.authorId], {
      title: "Sticker found",
      body: `${user.name} (@${me.handle}) found the sticker you left.`,
      url: "/map",
    });
  }
  const [info] = await describeDrops([drop], user.id);
  return json({ drop: info });
}
