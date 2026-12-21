import { Global, Module } from "@nestjs/common";
import { drizzle } from "drizzle-orm/node-postgres";

import { AUTH_DB, BACKUP_DB } from "./database.tokens";

/**
 * The two Postgres databases, injected with `@Inject(AUTH_DB)` / `@Inject(BACKUP_DB)`:
 * - AUTH_DATABASE_URL: accounts (Better Auth) and the friends graph (`schema/auth.ts`, `schema/social.ts`).
 * - BACKUP_DATABASE_URL: `.backup` files, shared packs, challenge entries and drops (`schema/backup.ts`).
 * They are separate on purpose: a problem with either leaves the other untouched. Migrations: `drizzle/auth`,
 * `drizzle/backup`.
 */
@Global()
@Module({
  providers: [
    { provide: AUTH_DB, useFactory: () => drizzle(process.env.AUTH_DATABASE_URL!) },
    { provide: BACKUP_DB, useFactory: () => drizzle(process.env.BACKUP_DATABASE_URL!) },
  ],
  exports: [AUTH_DB, BACKUP_DB],
})
export class DatabaseModule {}
