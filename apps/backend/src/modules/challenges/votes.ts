import { eq } from "drizzle-orm";

import type { Database } from "@/database/database.tokens";
import { challengeEntry, challengeVote } from "@/database/schema/backup";

/** Counts an entry's votes again after a change, so the stored number never drifts. */
export async function recountVotes(backupDb: Database, entryId: string) {
  const votes = await backupDb.$count(challengeVote, eq(challengeVote.entryId, entryId));
  await backupDb.update(challengeEntry).set({ voteCount: votes }).where(eq(challengeEntry.id, entryId));
  return votes;
}
