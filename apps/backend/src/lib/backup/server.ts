import { drizzle } from "drizzle-orm/node-postgres";

/**
 * Server-only. The backup database (`BACKUP_DATABASE_URL`, Postgres) is a different database from the account one:
 * a problem with either leaves the other untouched. Imported only by the `/api/backup` routes and the account hook.
 */
export const backupDb = drizzle(process.env.BACKUP_DATABASE_URL!);
