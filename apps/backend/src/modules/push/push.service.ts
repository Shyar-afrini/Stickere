import { Inject, Injectable, Logger } from "@nestjs/common";
import { inArray } from "drizzle-orm";

import { AUTH_DB, type Database } from "@/database/database.tokens";
import { pushToken } from "@/database/schema/social";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const TIMEOUT_MS = 3000;
const BATCH = 100;

export type Push = {
  title: string;
  body: string;
  /** Where a tap leads in the app, as an app path such as `/shared/abc`. */
  url: string;
};

type Ticket = { status: "ok" | "error"; details?: { error?: string } };

/**
 * Sends friend activity to people's phones through Expo's push service. A notification is a nice extra, never the
 * point of a request: failures are logged and swallowed, and the wait is short.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(@Inject(AUTH_DB) private readonly authDb: Database) {}

  async notify(userIds: string[], push: Push) {
    if (userIds.length === 0) return;
    try {
      const tokens = await this.authDb
        .select({ token: pushToken.token })
        .from(pushToken)
        .where(inArray(pushToken.userId, userIds));
      for (let i = 0; i < tokens.length; i += BATCH) {
        const batch = tokens.slice(i, i + BATCH).map(({ token }) => token);
        const response = await fetch(EXPO_PUSH_URL, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify(
            batch.map((to) => ({ to, title: push.title, body: push.body, data: { url: push.url }, sound: "default" })),
          ),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) continue;
        const { data } = (await response.json()) as { data?: Ticket[] };
        // A phone that uninstalled the app or turned notifications off: stop sending to it.
        const gone = batch.filter((_, index) => data?.[index]?.details?.error === "DeviceNotRegistered");
        if (gone.length) await this.authDb.delete(pushToken).where(inArray(pushToken.token, gone));
      }
    } catch (error) {
      this.logger.warn(`Push notification not sent: ${String(error)}`);
    }
  }
}
