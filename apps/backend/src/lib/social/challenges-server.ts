import { and, asc, desc, eq, inArray, lt, or } from "drizzle-orm";

import { challengeEntry, challengeVote } from "@/db/backup/schema";
import { backupDb } from "@/lib/backup/server";

import {
  previousWeek,
  themeFor,
  weekEnd,
  weekKey,
  type ChallengeEntryInfo,
  type ChallengeInfo,
  type ChallengeScope,
  type ChallengeState,
} from "@stickere/shared/social/growth";
import { blockedIds, friendIds, people } from "./server";

/** Server-only: who sees which weekly challenge entries, and how they look in the API. */

export type EntryRow = typeof challengeEntry.$inferSelect;

/** What the viewer's circle is: their friends and the people blocked either way. */
export async function circleOf(viewerId: string) {
  const [friends, blocked] = await Promise.all([friendIds(viewerId), blockedIds(viewerId)]);
  return { friends: new Set(friends), blocked };
}

type Circle = Awaited<ReturnType<typeof circleOf>>;

/** The author always; others when it isn't hidden or blocked and it is public or theirs is a friend's. */
export function canSeeEntry(entry: EntryRow, viewerId: string, circle: Circle) {
  if (entry.authorId === viewerId) return true;
  if (entry.hidden || circle.blocked.has(entry.authorId)) return false;
  return entry.visibility === "public" || circle.friends.has(entry.authorId);
}

export const challengeInfo = (week: string): ChallengeInfo => {
  const theme = themeFor(week);
  return { week, title: theme.title, hint: theme.hint, endsAt: weekEnd(week).toISOString() };
};

export async function findEntry(id: string) {
  const [entry] = await backupDb.select().from(challengeEntry).where(eq(challengeEntry.id, id));
  return entry ?? null;
}

const entryColumns = {
  id: challengeEntry.id,
  week: challengeEntry.week,
  authorId: challengeEntry.authorId,
  name: challengeEntry.name,
  width: challengeEntry.width,
  height: challengeEntry.height,
  visibility: challengeEntry.visibility,
  hidden: challengeEntry.hidden,
  voteCount: challengeEntry.voteCount,
  createdAt: challengeEntry.createdAt,
  mimeType: challengeEntry.mimeType,
};

type EntryListRow = Omit<EntryRow, "image">;

export async function describeEntries(rows: EntryListRow[], viewerId: string): Promise<ChallengeEntryInfo[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const [authors, mine] = await Promise.all([
    people(rows.map((row) => row.authorId)),
    backupDb
      .select({ entryId: challengeVote.entryId })
      .from(challengeVote)
      .where(and(eq(challengeVote.voterId, viewerId), inArray(challengeVote.entryId, ids))),
  ]);
  const voted = new Set(mine.map((row) => row.entryId));
  return rows.map((row) => ({
    id: row.id,
    week: row.week,
    name: row.name,
    width: row.width,
    height: row.height,
    visibility: row.visibility,
    author: authors.get(row.authorId) ?? { id: row.authorId, name: "Someone", handle: "" },
    isMine: row.authorId === viewerId,
    votes: row.voteCount,
    votedByMe: voted.has(row.id),
    hidden: row.hidden,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** A week's entries the viewer may see in a scope, most votes first, then the earliest. */
async function entriesFor(week: string, viewerId: string, scope: ChallengeScope, circle: Circle) {
  const authors = [viewerId, ...circle.friends];
  const rows = await backupDb
    .select(entryColumns)
    .from(challengeEntry)
    .where(
      and(
        eq(challengeEntry.week, week),
        scope === "friends"
          ? inArray(challengeEntry.authorId, authors)
          : or(inArray(challengeEntry.authorId, authors), eq(challengeEntry.visibility, "public")),
      ),
    )
    .orderBy(desc(challengeEntry.voteCount), asc(challengeEntry.createdAt))
    .limit(200);
  return rows.filter((row) => canSeeEntry({ ...row, image: Buffer.alloc(0) }, viewerId, circle));
}

/** The winner among what the viewer sees: the most votes (at least one), the earlier entry on a tie. */
const winnerOf = (rows: EntryListRow[]) => rows.find((row) => !row.hidden && row.voteCount > 0) ?? null;

export async function challengeState(viewerId: string, scope: ChallengeScope, now = new Date()): Promise<ChallengeState> {
  const week = weekKey(now);
  const last = previousWeek(week);
  const circle = await circleOf(viewerId);
  const [current, previous, pastMine] = await Promise.all([
    entriesFor(week, viewerId, scope, circle),
    entriesFor(last, viewerId, scope, circle),
    backupDb
      .select(entryColumns)
      .from(challengeEntry)
      .where(and(eq(challengeEntry.authorId, viewerId), lt(challengeEntry.week, week)))
      .orderBy(desc(challengeEntry.week))
      .limit(52),
  ]);

  // A win is a past week where the viewer's entry came first among them and their friends.
  let wins = 0;
  for (const entry of pastMine) {
    if (entry.voteCount === 0 || entry.hidden) continue;
    const among = await entriesFor(entry.week, viewerId, "friends", circle);
    if (winnerOf(among)?.id === entry.id) wins++;
  }

  const entries = await describeEntries(current, viewerId);
  const lastWinnerRow = winnerOf(previous);
  const [lastWinner] = lastWinnerRow ? await describeEntries([lastWinnerRow], viewerId) : [];
  return {
    challenge: challengeInfo(week),
    entries,
    myEntry: entries.find((entry) => entry.isMine) ?? null,
    lastWinner: lastWinner ? { challenge: challengeInfo(last), entry: lastWinner } : null,
    wins,
  };
}

/** Counts the votes again after a change, so the stored number never drifts. */
export async function recountVotes(entryId: string) {
  const votes = await backupDb.$count(challengeVote, eq(challengeVote.entryId, entryId));
  await backupDb.update(challengeEntry).set({ voteCount: votes }).where(eq(challengeEntry.id, entryId));
  return votes;
}
