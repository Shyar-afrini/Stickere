import { drizzle } from "drizzle-orm/node-postgres";

/**
 * Server-only. The account database (`AUTH_DATABASE_URL`, Postgres): Better Auth's tables plus the friends graph
 * (`src/db/auth/social.ts`). Its own module so the API routes and the tests can reach it without Better Auth.
 */
export const authDb = drizzle(process.env.AUTH_DATABASE_URL!);
