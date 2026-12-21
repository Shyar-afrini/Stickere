import { defineConfig } from "drizzle-kit";

// Reads `.env` when there is one (local runs); on Railway the variables come from the service.
try {
  process.loadEnvFile();
} catch {}

// The online Postgres account database (authentication and the friends graph). The backup database is `drizzle.backup.config.ts`;
// the on-device SQLite setup is `apps/mobile/drizzle.config.ts`.
export default defineConfig({
  schema: ["./src/database/schema/auth.ts", "./src/database/schema/social.ts"],
  out: "./drizzle/auth",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.AUTH_DATABASE_URL!,
  },
});
