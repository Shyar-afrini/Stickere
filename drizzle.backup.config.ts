import { defineConfig } from "drizzle-kit";

// The online Postgres database that holds `.backup` files, separate from the account database.
export default defineConfig({
  schema: "./src/db/backup/schema.ts",
  out: "./drizzle/backup",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.BACKUP_DATABASE_URL!,
  },
});
