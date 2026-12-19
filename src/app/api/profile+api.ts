import { eq } from "drizzle-orm";

import { profile } from "@/db/auth/social";
import { authDb } from "@/lib/auth/db";
import { getRequestUser } from "@/lib/auth/server";
import { isValidHandle, normalizeHandle } from "@/lib/social/rules";
import { ensureProfile, fail, json, readJson, unauthorized } from "@/lib/social/server";

/** The signed-in user's handle and invite code (made on first use). */
export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const me = await ensureProfile(user.id, user.name);
  return json({ profile: { id: user.id, name: user.name, handle: me.handle, inviteCode: me.inviteCode } });
}

/** Changes the handle. 409 when someone else has it. */
export async function PUT(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const body = await readJson<{ handle: string }>(request);
  const handle = typeof body?.handle === "string" ? normalizeHandle(body.handle) : "";
  if (!isValidHandle(handle)) return fail("INVALID_HANDLE", 400);

  const me = await ensureProfile(user.id, user.name);
  if (me.handle !== handle) {
    const [taken] = await authDb.select({ userId: profile.userId }).from(profile).where(eq(profile.handle, handle));
    if (taken) return fail("HANDLE_TAKEN", 409);
    try {
      await authDb.update(profile).set({ handle }).where(eq(profile.userId, user.id));
    } catch {
      // Taken between the check and the update.
      return fail("HANDLE_TAKEN", 409);
    }
  }
  return json({ profile: { id: user.id, name: user.name, handle, inviteCode: me.inviteCode } });
}
