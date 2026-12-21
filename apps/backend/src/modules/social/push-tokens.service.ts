import { Inject, Injectable } from "@nestjs/common";
import { and, eq } from "drizzle-orm";

import { invalidRequest } from "@/common/api-error";
import type { SessionUser } from "@/common/session-user";
import { AUTH_DB, type Database } from "@/database/database.tokens";
import { pushToken } from "@/database/schema/social";

import type { PushTokenDto } from "./dto/social.dto";

// Expo push tokens look like `ExponentPushToken[...]`.
const TOKEN = /^Expo(nent)?PushToken\[[\w-]+\]$/;

@Injectable()
export class PushTokensService {
  constructor(@Inject(AUTH_DB) private readonly authDb: Database) {}

  /** Registers this device for friend activity notifications (a token moves to whoever signed in last). */
  async register(user: SessionUser, body: PushTokenDto) {
    const token = typeof body?.token === "string" ? body.token : "";
    const platform = body?.platform === "ios" || body?.platform === "android" ? body.platform : null;
    if (!TOKEN.test(token) || !platform) throw invalidRequest();
    await this.authDb
      .insert(pushToken)
      .values({ token, userId: user.id, platform })
      .onConflictDoUpdate({ target: pushToken.token, set: { userId: user.id, platform, updatedAt: new Date() } });
    return { ok: true };
  }

  /** Stops notifications to this device, on sign-out or when they are turned off. */
  async remove(user: SessionUser, body: PushTokenDto) {
    if (typeof body?.token !== "string") throw invalidRequest();
    await this.authDb.delete(pushToken).where(and(eq(pushToken.token, body.token), eq(pushToken.userId, user.id)));
    return { ok: true };
  }
}
