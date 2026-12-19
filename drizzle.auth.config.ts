import { defineConfig } from "drizzle-kit";

// The online Postgres account database (authentication and the friends graph). The backup database is `drizzle.backup.config.ts`;
// the on-device SQLite setup is `drizzle.config.ts`.
export default defineConfig({
  schema: ["./src/db/auth/schema.ts", "./src/db/auth/social.ts"],
  out: "./drizzle/auth",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.AUTH_DATABASE_URL!,
  },
});
