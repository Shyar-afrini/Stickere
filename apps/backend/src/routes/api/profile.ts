import { count, eq } from "drizzle-orm";

import { profile } from "@/db/auth/social";
import { authDb } from "@/lib/auth/db";
import { getRequestUser } from "@/lib/auth/server";
import { MAX_BIO } from "@stickere/shared/social/growth";
import { isValidHandle, normalizeHandle } from "@stickere/shared/social/rules";
import { ensureProfile, fail, json, readJson, unauthorized } from "@/lib/social/server";

type ProfileRow = typeof profile.$inferSelect;

/** The profile as its owner sees it, with how many people joined through their invite (for invite rewards). */
async function own(user: { id: string; name: string }, row: ProfileRow) {
  const [{ joined }] = await authDb.select({ joined: count() }).from(profile).where(eq(profile.invitedBy, user.id));
  return json({
    profile: {
      id: user.id,
      name: user.name,
      handle: row.handle,
      inviteCode: row.inviteCode,
      isPublic: row.isPublic,
      bio: row.bio,
      invitesJoined: joined,
    },
  });
}

/** The signed-in user's handle, invite code and creator page settings (made on first use). */
export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  return own(user, await ensureProfile(user.id, user.name));
}

/**
 * Changes any of the handle (409 when someone else has it), the bio, and whether the creator page is public. Making
 * it private also takes the user's packs out of Discover, since Discover only lists public creators.
 */
export async function PUT(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const body = await readJson<{ handle: string; bio: string; isPublic: boolean }>(request);
  if (!body) return fail("INVALID_REQUEST", 400);
  const me = await ensureProfile(user.id, user.name);
  const changes: Partial<ProfileRow> = {};

  if (body.handle !== undefined) {
    const handle = typeof body.handle === "string" ? normalizeHandle(body.handle) : "";
    if (!isValidHandle(handle)) return fail("INVALID_HANDLE", 400);
    if (handle !== me.handle) {
      const [taken] = await authDb.select({ userId: profile.userId }).from(profile).where(eq(profile.handle, handle));
      if (taken) return fail("HANDLE_TAKEN", 409);
      changes.handle = handle;
    }
  }
  if (body.bio !== undefined) {
    if (typeof body.bio !== "string" || body.bio.trim().length > MAX_BIO) return fail("INVALID_BIO", 400);
    changes.bio = body.bio.trim();
  }
  if (body.isPublic !== undefined) changes.isPublic = body.isPublic === true;

  if (Object.keys(changes).length === 0) return own(user, me);
  try {
    const [updated] = await authDb.update(profile).set(changes).where(eq(profile.userId, user.id)).returning();
    return own(user, updated);
  } catch {
    // The handle was taken between the check and the update.
    return fail("HANDLE_TAKEN", 409);
  }
}
