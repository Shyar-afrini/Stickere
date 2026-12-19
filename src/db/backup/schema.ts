import { boolean, customType, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

/**
 * One row per `.backup` file a signed-in user uploaded. Server-only, in its own Postgres database (`BACKUP_DATABASE_URL`),
 * apart from the account database (`src/db/auth`) and from the on-device SQLite schema (`src/db/schema`).
 * `userId` is a Better Auth user id kept as plain text: there is no foreign key across databases, so deleting an
 * account removes its backups through the `beforeDelete` hook in `lib/auth/server.ts`.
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
 * to it. `ownerId` is a Better Auth user id, as in `backup`: account deletion cleans these up in `lib/auth/server.ts`.
 */
export const sharedPack = pgTable(
  "sharedPack",
  {
    id: text("id").primaryKey(),
    ownerId: text("ownerId").notNull(),
    name: text("name").notNull(),
    visibility: text("visibility", { enum: ["friends", "public"] }).notNull().default("friends"),
    friendsCanAdd: boolean("friendsCanAdd").notNull().default(false),
    createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("sharedPack_ownerId_idx").on(t.ownerId, t.updatedAt)],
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
