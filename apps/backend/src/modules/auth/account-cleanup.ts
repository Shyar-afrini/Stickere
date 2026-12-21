import { eq } from "drizzle-orm";

import type { Database } from "@/database/database.tokens";
import {
  backup,
  challengeEntry,
  challengeVote,
  dropCollect,
  packSave,
  sharedPack,
  sharedSticker,
  stickerDrop,
} from "@/database/schema/backup";
import { recountVotes } from "@/modules/challenges/votes";

/**
 * Runs before an account is deleted. The backup database has no link to the account one, so the account's backups,
 * the packs it shared, the stickers it added to friends' packs, its challenge entries, votes, saves, drops and
 * collections are removed here. Its friends, blocks, reports and push tokens go with the user row (foreign keys).
 */
export async function removeAccountContent(backupDb: Database, userId: string) {
  await backupDb.delete(backup).where(eq(backup.userId, userId));
  await backupDb.delete(sharedSticker).where(eq(sharedSticker.authorId, userId));
  await backupDb.delete(sharedPack).where(eq(sharedPack.ownerId, userId));
  await backupDb.delete(packSave).where(eq(packSave.userId, userId));
  await backupDb.delete(challengeEntry).where(eq(challengeEntry.authorId, userId));
  // Their votes go too, and the entries they voted for count again.
  const votes = await backupDb
    .delete(challengeVote)
    .where(eq(challengeVote.voterId, userId))
    .returning({ entryId: challengeVote.entryId });
  for (const { entryId } of votes) await recountVotes(backupDb, entryId);
  await backupDb.delete(stickerDrop).where(eq(stickerDrop.authorId, userId));
  await backupDb.delete(dropCollect).where(eq(dropCollect.userId, userId));
  // Remixes elsewhere keep their image but no longer point at a person who left.
  await backupDb
    .update(sharedSticker)
    .set({ remixOfAuthorId: null })
    .where(eq(sharedSticker.remixOfAuthorId, userId));
}
