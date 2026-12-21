import { Inject, Injectable } from "@nestjs/common";
import { and, asc, desc, eq, inArray, lt, or } from "drizzle-orm";

import { ApiError, invalidRequest, notFound } from "@/common/api-error";
import { parseImageUpload } from "@/common/image-upload";
import type { SessionUser } from "@/common/session-user";
import { newShareId } from "@/common/share-id";
import { BACKUP_DB, type Database } from "@/database/database.tokens";
import { challengeEntry, challengeVote } from "@/database/schema/backup";
import { PushService } from "@/modules/push/push.service";
import { FriendsGraphService, type Circle } from "@/modules/social/friends-graph.service";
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

import type { EnterChallengeDto } from "./dto/challenges.dto";
import { recountVotes } from "./votes";

export type EntryRow = typeof challengeEntry.$inferSelect;
type EntryListRow = Omit<EntryRow, "image">;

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

/** The author always; others when it isn't hidden or blocked and it is public or the author is a friend. */
export function canSeeEntry(entry: EntryListRow, viewerId: string, circle: Circle) {
  if (entry.authorId === viewerId) return true;
  if (entry.hidden || circle.blocked.has(entry.authorId)) return false;
  return entry.visibility === "public" || circle.friends.has(entry.authorId);
}

export const challengeInfo = (week: string): ChallengeInfo => {
  const theme = themeFor(week);
  return { week, title: theme.title, hint: theme.hint, endsAt: weekEnd(week).toISOString() };
};

/** The winner among what the viewer sees: the most votes (at least one), the earlier entry on a tie. */
const winnerOf = (rows: EntryListRow[]) => rows.find((row) => !row.hidden && row.voteCount > 0) ?? null;

/** The weekly challenge: entries, votes, last week's winner and the viewer's wins. */
@Injectable()
export class ChallengesService {
  constructor(
    @Inject(BACKUP_DB) private readonly backupDb: Database,
    private readonly graph: FriendsGraphService,
    private readonly push: PushService,
  ) {}

  async find(id: string) {
    const [entry] = await this.backupDb.select().from(challengeEntry).where(eq(challengeEntry.id, id));
    return entry ?? null;
  }

  /** The entry when the viewer may see it, otherwise NOT_FOUND. */
  async findVisible(id: string, viewerId: string) {
    const entry = await this.find(id);
    if (!entry || !canSeeEntry(entry, viewerId, await this.graph.circleOf(viewerId))) throw notFound();
    return entry;
  }

  async describe(rows: EntryListRow[], viewerId: string): Promise<ChallengeEntryInfo[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const [authors, mine] = await Promise.all([
      this.graph.people(rows.map((row) => row.authorId)),
      this.backupDb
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
  private async entriesFor(week: string, viewerId: string, scope: ChallengeScope, circle: Circle) {
    const authors = [viewerId, ...circle.friends];
    const rows = await this.backupDb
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
    return rows.filter((row) => canSeeEntry(row, viewerId, circle));
  }

  /**
   * This week's challenge with the entries the user may see in the scope, their own entry, last week's winner in
   * the same scope, and how many weeks they won.
   */
  async state(viewerId: string, scope: ChallengeScope, now = new Date()): Promise<ChallengeState> {
    const week = weekKey(now);
    const last = previousWeek(week);
    const circle = await this.graph.circleOf(viewerId);
    const [current, previous, pastMine] = await Promise.all([
      this.entriesFor(week, viewerId, scope, circle),
      this.entriesFor(last, viewerId, scope, circle),
      this.backupDb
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
      const among = await this.entriesFor(entry.week, viewerId, "friends", circle);
      if (winnerOf(among)?.id === entry.id) wins++;
    }

    const entries = await this.describe(current, viewerId);
    const lastWinnerRow = winnerOf(previous);
    const [lastWinner] = lastWinnerRow ? await this.describe([lastWinnerRow], viewerId) : [];
    return {
      challenge: challengeInfo(week),
      entries,
      myEntry: entries.find((entry) => entry.isMine) ?? null,
      lastWinner: lastWinner ? { challenge: challengeInfo(last), entry: lastWinner } : null,
      wins,
    };
  }

  /**
   * Enters a sticker in this week's challenge. One entry a person a week: entering again replaces the last one (and
   * its votes). Friends see it; `visibility: "public"` adds it to the everyone view.
   */
  async enter(user: SessionUser, body: EnterChallengeDto) {
    if (!body) throw invalidRequest();
    const parsed = parseImageUpload(body);
    if ("error" in parsed) throw new ApiError(parsed.error, parsed.error === "TOO_LARGE" ? 413 : 400);

    const week = weekKey(new Date());
    const values = {
      id: newShareId(),
      week,
      authorId: user.id,
      name: parsed.name,
      mimeType: parsed.mimeType,
      width: parsed.width,
      height: parsed.height,
      image: Buffer.from(parsed.image),
      visibility: body.visibility === "public" ? ("public" as const) : ("friends" as const),
    };
    const { row, replaced } = await this.backupDb.transaction(async (tx) => {
      const [previous] = await tx
        .delete(challengeEntry)
        .where(and(eq(challengeEntry.week, week), eq(challengeEntry.authorId, user.id)))
        .returning({ id: challengeEntry.id });
      const [inserted] = await tx.insert(challengeEntry).values(values).returning();
      return { row: inserted, replaced: Boolean(previous) };
    });

    // Friends hear about a first entry only, not every change of mind.
    if (!replaced) {
      const me = await this.graph.ensureProfile(user.id, user.name);
      await this.push.notify(await this.graph.friendIds(user.id), {
        title: challengeInfo(week).title,
        body: `${user.name} (@${me.handle}) entered this week’s challenge. Go vote!`,
        url: "/challenge",
      });
    }
    const [entry] = await this.describe([row], user.id);
    return { entry, replaced };
  }

  /** Withdraws the user's own entry, with its votes. */
  async withdraw(user: SessionUser, id: string) {
    const entry = await this.find(id);
    if (!entry || entry.authorId !== user.id) throw notFound();
    await this.backupDb.delete(challengeEntry).where(eq(challengeEntry.id, id));
    return { ok: true };
  }

  /** The entry, when this user may vote on it: one they can see, from this week, and not their own. */
  private async votable(user: SessionUser, id: string) {
    const entry = await this.findVisible(id, user.id);
    if (entry.authorId === user.id) throw new ApiError("OWN_ENTRY", 400);
    if (entry.week !== weekKey(new Date())) throw new ApiError("CHALLENGE_ENDED", 409);
    return entry;
  }

  /** Votes for an entry (once; voting again changes nothing). */
  async vote(user: SessionUser, id: string) {
    await this.votable(user, id);
    await this.backupDb.insert(challengeVote).values({ entryId: id, voterId: user.id }).onConflictDoNothing();
    return { votes: await recountVotes(this.backupDb, id), votedByMe: true };
  }

  /** Takes the vote back. */
  async unvote(user: SessionUser, id: string) {
    await this.votable(user, id);
    await this.backupDb
      .delete(challengeVote)
      .where(and(eq(challengeVote.entryId, id), eq(challengeVote.voterId, user.id)));
    return { votes: await recountVotes(this.backupDb, id), votedByMe: false };
  }
}
