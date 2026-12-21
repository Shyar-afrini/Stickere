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

// Loaded after the check: the route handlers set up both database clients as they are imported.
const { AppModule } = await import("./app.module");

const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  // The handlers read the raw body themselves (JSON, sticker images, sounds, `.backup` files).
  bodyParser: false,
});
// Railway's edge terminates https: trust its X-Forwarded-* headers for the request's protocol and address.
app.set("trust proxy", true);
// Railway sends SIGTERM when the service goes to sleep or is redeployed: finish open requests, then exit cleanly.
app.enableShutdownHooks();

const port = Number(process.env.PORT) || 3000;
await app.listen(port);
console.log(`Stickerê API listening on port ${port}`);
