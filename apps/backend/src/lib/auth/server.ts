import { expo } from "@better-auth/expo";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";

import * as schema from "@/db/auth/schema";
import {
  backup,
  challengeEntry,
  challengeVote,
  dropCollect,
  packSave,
  sharedPack,
  sharedSticker,
  stickerDrop,
} from "@/db/backup/schema";
import { authDb } from "@/lib/auth/db";
import { recountVotes } from "@/lib/social/challenges-server";
import { backupDb } from "@/lib/backup/server";

/**
 * Server-only. Imported by the `/api/auth` route, never by a screen or component: this file reads server secrets
 * and talks to the production database, so it must stay out of the native bundle.
 *
 * The account database lives online (`AUTH_DATABASE_URL`, Postgres), reached through Drizzle, and holds
 * authentication data and the friends graph. Backups and shared packs are in a separate database, and the sticker
 * library stays on the device in SQLite.
 */
const db = authDb;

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
      // The backup database has no link to this one, so the account's backups, the packs it shared and the stickers
      // it added to friends' packs are removed here. Its friends, blocks and push tokens go with the user row.
      beforeDelete: async (user) => {
        await backupDb.delete(backup).where(eq(backup.userId, user.id));
        await backupDb.delete(sharedSticker).where(eq(sharedSticker.authorId, user.id));
        await backupDb.delete(sharedPack).where(eq(sharedPack.ownerId, user.id));
        await backupDb.delete(packSave).where(eq(packSave.userId, user.id));
        await backupDb.delete(challengeEntry).where(eq(challengeEntry.authorId, user.id));
        // Their votes go too, and the entries they voted for count again.
        const votes = await backupDb
          .delete(challengeVote)
          .where(eq(challengeVote.voterId, user.id))
          .returning({ entryId: challengeVote.entryId });
        for (const { entryId } of votes) await recountVotes(entryId);
        await backupDb.delete(stickerDrop).where(eq(stickerDrop.authorId, user.id));
        await backupDb.delete(dropCollect).where(eq(dropCollect.userId, user.id));
        // Remixes elsewhere keep their image but no longer point at a person who left.
        await backupDb
          .update(sharedSticker)
          .set({ remixOfAuthorId: null })
          .where(eq(sharedSticker.remixOfAuthorId, user.id));
      },
    },
  },
});

/** The signed-in user behind a request (from the session cookie the app sends), or null. */
export async function getRequestUser(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  return session?.user ?? null;
}
