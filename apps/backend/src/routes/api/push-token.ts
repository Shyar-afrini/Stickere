import { and, eq } from "drizzle-orm";

import { pushToken } from "@/db/auth/social";
import { authDb } from "@/lib/auth/db";
import { getRequestUser } from "@/lib/auth/server";
import { fail, json, readJson, unauthorized } from "@/lib/social/server";

// Expo push tokens look like `ExponentPushToken[...]`.
const TOKEN = /^Expo(nent)?PushToken\[[\w-]+\]$/;

/** Registers this device for friend activity notifications (a token moves to whoever signed in last). */
export async function PUT(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const body = await readJson<{ token: string; platform: string }>(request);
  const token = typeof body?.token === "string" ? body.token : "";
  const platform = body?.platform === "ios" || body?.platform === "android" ? body.platform : null;
  if (!TOKEN.test(token) || !platform) return fail("INVALID_REQUEST", 400);
  await authDb
    .insert(pushToken)
    .values({ token, userId: user.id, platform })
    .onConflictDoUpdate({ target: pushToken.token, set: { userId: user.id, platform, updatedAt: new Date() } });
  return json({ ok: true });
}

/** Stops notifications to this device, on sign-out or when they are turned off. */
export async function DELETE(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const body = await readJson<{ token: string }>(request);
  if (typeof body?.token !== "string") return fail("INVALID_REQUEST", 400);
  await authDb.delete(pushToken).where(and(eq(pushToken.token, body.token), eq(pushToken.userId, user.id)));
  return json({ ok: true });
}
