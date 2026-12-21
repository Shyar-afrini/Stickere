import type { NodePgDatabase } from "drizzle-orm/node-postgres";

/** Injection tokens for the two Postgres databases (see `database.module.ts`). */
export const AUTH_DB = Symbol("AUTH_DB");
export const BACKUP_DB = Symbol("BACKUP_DB");

/** A Drizzle database. Tests put an in-memory Postgres (PGlite) behind the same type. */
export type Database = NodePgDatabase;
