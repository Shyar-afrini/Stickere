import { count, eq } from "drizzle-orm";

import { sharedPack } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";
import { MAX_PACK_NAME, MAX_SHARED_PACKS, type Visibility } from "@stickere/shared/social/rules";
import { detail, newShareId, packsFor } from "@/lib/social/packs-server";
import { fail, json, readJson, unauthorized } from "@/lib/social/server";

/** Packs the signed-in user shared, and the ones their friends shared. */
export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  return json({ packs: await packsFor(user.id) });
}

/** Shares a new, empty pack: stickers are added one by one to `/api/packs/[id]/stickers`. Friends only by default. */
export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const body = await readJson<{ name: string; visibility: Visibility; friendsCanAdd: boolean; listed: boolean }>(
    request,
  );
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > MAX_PACK_NAME) return fail("INVALID_NAME", 400);

  const [{ owned }] = await backupDb
    .select({ owned: count() })
    .from(sharedPack)
    .where(eq(sharedPack.ownerId, user.id));
  if (owned >= MAX_SHARED_PACKS) return fail("TOO_MANY_PACKS", 409);

  const visibility = body?.visibility === "public" ? "public" : "friends";
  const [pack] = await backupDb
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
  return json({ pack: await detail(pack, user.id) }, 201);
}
