import { expo } from "@better-auth/expo";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";

import * as schema from "@/db/auth/schema";
import { backup } from "@/db/backup/schema";
import { backupDb } from "@/lib/backup/server";

/**
 * Server-only. Imported by the `/api/auth` route, never by a screen or component: this file reads server secrets
 * and talks to the production database, so it must stay out of the native bundle.
 *
 * The account database lives online (`AUTH_DATABASE_URL`, Postgres), reached through Drizzle, and holds
 * authentication data only. Backups are in a separate database and the sticker data stays on the device in SQLite.
 */
const db = drizzle(process.env.AUTH_DATABASE_URL!);

export const auth = betterAuth({
  appName: "Stickerê",
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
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
      // The backup database has no link to this one, so the account's backups are removed here.
      beforeDelete: async (user) => {
        await backupDb.delete(backup).where(eq(backup.userId, user.id));
      },
    },
  },
});

/** The signed-in user behind a request (from the session cookie the app sends), or null. */
export async function getRequestUser(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  return session?.user ?? null;
}
