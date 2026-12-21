import { defineConfig } from "drizzle-kit";

// Reads `.env` when there is one (local runs); on Railway the variables come from the service.
try {
  process.loadEnvFile();
} catch {}

// The online Postgres database that holds `.backup` files, separate from the account database.
export default defineConfig({
  schema: "./src/database/schema/backup.ts",
  out: "./drizzle/backup",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.BACKUP_DATABASE_URL!,
  },
});
