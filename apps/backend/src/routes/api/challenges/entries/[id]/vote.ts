import { and, eq } from "drizzle-orm";

import { challengeVote } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";
import { canSeeEntry, circleOf, findEntry, recountVotes } from "@/lib/social/challenges-server";
import { weekKey } from "@stickere/shared/social/growth";
import { fail, json, notFound, unauthorized } from "@/lib/social/server";

/** The entry, when this user may vote on it: one they can see, from this week, and not their own. */
async function votable(
  request: Request,
  id: string,
): Promise<{ error: Response } | { error: null; user: { id: string } }> {
  const user = await getRequestUser(request);
  if (!user) return { error: unauthorized() };
  const entry = await findEntry(id);
  if (!entry || !canSeeEntry(entry, user.id, await circleOf(user.id))) return { error: notFound() };
  if (entry.authorId === user.id) return { error: fail("OWN_ENTRY", 400) };
  if (entry.week !== weekKey(new Date())) return { error: fail("CHALLENGE_ENDED", 409) };
  return { error: null, user };
}

/** Votes for an entry (once; voting again changes nothing). */
export async function PUT(request: Request, { id }: Record<string, string>) {
  const result = await votable(request, id);
  if (result.error) return result.error;
  await backupDb.insert(challengeVote).values({ entryId: id, voterId: result.user.id }).onConflictDoNothing();
  return json({ votes: await recountVotes(id), votedByMe: true });
}

/** Takes the vote back. */
export async function DELETE(request: Request, { id }: Record<string, string>) {
  const result = await votable(request, id);
  if (result.error) return result.error;
  await backupDb
    .delete(challengeVote)
    .where(and(eq(challengeVote.entryId, id), eq(challengeVote.voterId, result.user.id)));
  return json({ votes: await recountVotes(id), votedByMe: false });
}
