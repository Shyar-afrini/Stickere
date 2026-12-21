// The Stickerê API (NestJS on Express): `/api/*` (accounts, backups, sounds, friends, shared packs, challenges,
// drops) and the share-link pages (`/p/<pack>`, `/f/<invite>`, `/c/<creator>`). Railway runs its build
// (`dist/index.js`); it listens on PORT and reads the server secrets from the environment (see `.env.example`).
import "reflect-metadata";

import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";

const REQUIRED = ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "AUTH_DATABASE_URL", "BACKUP_DATABASE_URL"];
const missing = REQUIRED.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`Missing environment variables: ${missing.join(", ")}`);
  process.exit(1);
}

const { AppModule } = await import("./app.module");
const { configureApp } = await import("./app.setup");

// `configureApp` installs the one body parser (raw bytes) that every route reads.
const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
configureApp(app);

const port = Number(process.env.PORT) || 3000;
await app.listen(port);
console.log(`Stickerê API listening on port ${port}`);
