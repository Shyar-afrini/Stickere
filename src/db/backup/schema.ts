import { customType, index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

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
