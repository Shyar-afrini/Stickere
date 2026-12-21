import {
  boolean,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

/**
 * One row per `.backup` file a signed-in user uploaded. Server-only, in its own Postgres database (`BACKUP_DATABASE_URL`),
 * apart from the account database (`auth.ts`, `social.ts`) and from the app's on-device SQLite schema.
 * `userId` is a Better Auth user id kept as plain text: there is no foreign key across databases, so deleting an
 * account removes its backups through the `beforeDelete` hook (`modules/auth/account-cleanup.ts`).
 * The file is kept whole in `data`; the counts come from its manifest so the app can show them without downloading it.
 */
export const backup = pgTable(
  "backup",
  {
    id: text("id").primaryKey(),
    userId: text("userId").notNull(),
    fileName: text("fileName").notNull(),
    size: integer("size").notNull(),
    packCount: integer("packCount").notNull(),
    stickerCount: integer("stickerCount").notNull(),
    createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
    data: bytea("data").notNull(),
  },
  (table) => [index("backup_userId_createdAt_idx").on(table.userId, table.createdAt)],
);

/**
 * A pack shared from the app. Visible to the owner's friends, or to anyone with its link when `visibility` is
 * `public` (off by default: sharing is meant for friends first). With `friendsCanAdd`, friends add their own stickers
 * to it. `ownerId` is a Better Auth user id, as in `backup`: account deletion cleans these up (`modules/auth/account-cleanup.ts`).
 */
export const sharedPack = pgTable(
  "sharedPack",
  {
    id: text("id").primaryKey(),
    ownerId: text("ownerId").notNull(),
    name: text("name").notNull(),
    visibility: text("visibility", { enum: ["friends", "public"] }).notNull().default("friends"),
    friendsCanAdd: boolean("friendsCanAdd").notNull().default(false),
    /** Shown in Discover. Only takes effect while the pack is public and its owner's profile is public. */
    listed: boolean("listed").notNull().default(false),
    /** Hidden from everyone but the owner after several reports, until someone reviews it. */
    hidden: boolean("hidden").notNull().default(false),
    /** How many people saved it to their phone: Discover sorts by this. */
    saveCount: integer("saveCount").notNull().default(0),
    createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("sharedPack_ownerId_idx").on(t.ownerId, t.updatedAt),
    index("sharedPack_discover_idx").on(t.listed, t.saveCount),
  ],
);

/** Who saved a shared pack, so each person counts once in `sharedPack.saveCount`. */
export const packSave = pgTable(
  "packSave",
  {
    packId: text("packId")
      .notNull()
      .references(() => sharedPack.id, { onDelete: "cascade" }),
    userId: text("userId").notNull(),
    createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.packId, t.userId] }), index("packSave_userId_idx").on(t.userId)],
);

/**
 * One sticker in a shared pack, with its image (and sound) bytes. `authorId` is whoever added it, which is the
 * owner or a friend. A remix keeps a link to the sticker it came from and that sticker's author, for the credit.
 */
export const sharedSticker = pgTable(
  "sharedSticker",
  {
    id: text("id").primaryKey(),
    packId: text("packId")
      .notNull()
      .references(() => sharedPack.id, { onDelete: "cascade" }),
    authorId: text("authorId").notNull(),
    name: text("name").notNull(),
    emojis: jsonb("emojis").$type<string[]>().notNull().default([]),
    mimeType: text("mimeType").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    image: bytea("image").notNull(),
    sound: bytea("sound"),
    soundDurationMs: integer("soundDurationMs"),
    remixOfId: text("remixOfId"),
    remixOfAuthorId: text("remixOfAuthorId"),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("sharedSticker_packId_idx").on(t.packId, t.position),
    index("sharedSticker_authorId_idx").on(t.authorId),
  ],
);

/**
 * A sticker entered in a weekly challenge (`week` is an ISO week such as "2026-W51"), one per person a week.
 * Friends see it by default; `public` puts it in the everyone view too. `voteCount` mirrors `challengeVote`.
 */
export const challengeEntry = pgTable(
  "challengeEntry",
  {
    id: text("id").primaryKey(),
    week: text("week").notNull(),
    authorId: text("authorId").notNull(),
    name: text("name").notNull(),
    mimeType: text("mimeType").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    image: bytea("image").notNull(),
    visibility: text("visibility", { enum: ["friends", "public"] }).notNull().default("friends"),
    hidden: boolean("hidden").notNull().default(false),
    voteCount: integer("voteCount").notNull().default(0),
    createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    unique("challengeEntry_week_author").on(t.week, t.authorId),
    index("challengeEntry_week_idx").on(t.week, t.voteCount),
    index("challengeEntry_authorId_idx").on(t.authorId),
  ],
);

/** One vote per person per entry. */
export const challengeVote = pgTable(
  "challengeVote",
  {
    entryId: text("entryId")
      .notNull()
      .references(() => challengeEntry.id, { onDelete: "cascade" }),
    voterId: text("voterId").notNull(),
    createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.entryId, t.voterId] }), index("challengeVote_voterId_idx").on(t.voterId)],
);

/**
 * A sticker left at a place for friends to find. Friends see where it is; the picture opens only for someone who
 * collected it by being within reach. Gone after `expiresAt`.
 */
export const stickerDrop = pgTable(
  "stickerDrop",
  {
    id: text("id").primaryKey(),
    authorId: text("authorId").notNull(),
    name: text("name").notNull(),
    mimeType: text("mimeType").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    image: bytea("image").notNull(),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
    createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("stickerDrop_authorId_idx").on(t.authorId, t.expiresAt)],
);

export const dropCollect = pgTable(
  "dropCollect",
  {
    dropId: text("dropId")
      .notNull()
      .references(() => stickerDrop.id, { onDelete: "cascade" }),
    userId: text("userId").notNull(),
    createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.dropId, t.userId] }), index("dropCollect_userId_idx").on(t.userId)],
);
