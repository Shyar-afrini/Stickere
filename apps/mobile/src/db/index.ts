import { drizzle } from "drizzle-orm/expo-sqlite";
import { openDatabaseSync } from "expo-sqlite";

import * as schema from "./schema";

const expoDb = openDatabaseSync("stickere.db", {
  enableChangeListener: true,
});

export const db = drizzle(expoDb, { schema });

/**
 * Makes SQLite enforce the schema's foreign keys (it doesn't by default), so no write can leave a sticker in a
 * pack that doesn't exist. Called once the migrations have run: a migration that rebuilds a table must not
 * trigger the `on delete` actions of the tables that point at it.
 */
export function enforceForeignKeys() {
  expoDb.execSync("PRAGMA foreign_keys = ON");
}
