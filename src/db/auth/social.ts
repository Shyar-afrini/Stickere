import { sql } from "drizzle-orm";
import { boolean, check, index, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

import { user } from "./schema";

/**
 * The friends graph, in the account database next to Better Auth's tables (so deleting a user removes all of it).
 * Server-only. Shared packs and their stickers live in the backup database (`src/db/backup/schema.ts`).
 */

const userId = (name: string) =>
  text(name)
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

const createdAt = () => timestamp("createdAt", { withTimezone: true }).defaultNow().notNull();

/**
 * How friends find each other: a unique @handle, and a secret invite code that makes a link. `isPublic` (off by
 * default) opens a creator page anyone can see and lets packs appear in Discover. `invitedBy` is who invited a new
 * account, for invite rewards.
 */
export const profile = pgTable(
  "profile",
  {
    userId: userId("userId").primaryKey(),
    handle: text("handle").notNull().unique(),
    inviteCode: text("inviteCode").notNull().unique(),
    isPublic: boolean("isPublic").notNull().default(false),
    bio: text("bio").notNull().default(""),
    invitedBy: text("invitedBy").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("profile_invitedBy_idx").on(t.invitedBy)],
);

/**
 * One row per pair of people, stored with the smaller id first so a pair can't appear twice. `requesterId` says who
 * asked; `pending` until the other one accepts. An invite link skips straight to `accepted`.
 */
export const friendship = pgTable(
  "friendship",
  {
    userLow: userId("userLow"),
    userHigh: userId("userHigh"),
    requesterId: text("requesterId").notNull(),
    status: text("status", { enum: ["pending", "accepted"] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userLow, t.userHigh] }),
    check("friendship_ordered", sql`${t.userLow} < ${t.userHigh}`),
    index("friendship_userHigh_idx").on(t.userHigh),
  ],
);

/** A block hides each person from the other: no requests, no packs, no profile. */
export const block = pgTable(
  "block",
  {
    blockerId: userId("blockerId"),
    blockedId: userId("blockedId"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] }), index("block_blockedId_idx").on(t.blockedId)],
);

/** Reports for a person to review. Kept when the reported thing is deleted, so repeat problems stay visible. */
export const report = pgTable(
  "report",
  {
    id: text("id").primaryKey(),
    reporterId: userId("reporterId"),
    kind: text("kind", { enum: ["user", "pack", "sticker", "entry"] }).notNull(),
    targetId: text("targetId").notNull(),
    reason: text("reason").notNull(),
    status: text("status", { enum: ["open", "closed"] }).notNull().default("open"),
    createdAt: createdAt(),
  },
  (t) => [
    index("report_status_idx").on(t.status, t.createdAt),
    index("report_reporterId_idx").on(t.reporterId, t.createdAt),
    index("report_target_idx").on(t.kind, t.targetId),
  ],
);

/** Expo push tokens of the devices a user is signed in on, for friend activity notifications. */
export const pushToken = pgTable(
  "pushToken",
  {
    token: text("token").primaryKey(),
    userId: userId("userId"),
    platform: text("platform").notNull(),
    updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("pushToken_userId_idx").on(t.userId)],
);
