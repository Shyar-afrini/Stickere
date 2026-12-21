import { expo } from "@better-auth/expo";
import { Inject, Injectable } from "@nestjs/common";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

import type { SessionUser } from "@/common/session-user";
import { AUTH_DB, BACKUP_DB, type Database } from "@/database/database.tokens";
import * as schema from "@/database/schema/auth";

import { removeAccountContent } from "./account-cleanup";

const createAuth = (authDb: Database, backupDb: Database) =>
  betterAuth({
    appName: "Stickerê",
    database: drizzleAdapter(authDb, { provider: "pg", schema }),
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL,
    // The app's own scheme, for the deep links the Expo plugin hands back after sign-in.
    trustedOrigins: ["stickere://"],
    plugins: [expo()],
    // Railway's edge puts the caller's address in X-Real-IP (X-Forwarded-For holds a chain Better Auth won't trust
    // without a proxy list), so sign-in rate limits apply per person instead of to everyone at once.
    advanced: {
      ipAddress: { ipAddressHeaders: ["x-real-ip"] },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
    },
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => removeAccountContent(backupDb, user.id),
      },
    },
  });

/**
 * Accounts (Better Auth): sign-up, sign-in, sessions, passwords and account deletion, stored in the account database.
 * Backups and shared content are in the backup database, and the sticker library stays on the phone.
 */
@Injectable()
export class AuthService {
  readonly auth: ReturnType<typeof createAuth>;

  constructor(@Inject(AUTH_DB) authDb: Database, @Inject(BACKUP_DB) backupDb: Database) {
    this.auth = createAuth(authDb, backupDb);
  }

  /** Answers one Better Auth route (`/api/auth/*`). */
  handle(request: Request) {
    return this.auth.handler(request);
  }

  /** The signed-in user behind a request (from the session cookie the app sends), or null. */
  async getUser(headers: Headers): Promise<SessionUser | null> {
    const session = await this.auth.api.getSession({ headers });
    return session?.user ?? null;
  }
}
