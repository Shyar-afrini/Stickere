// The Stickerê API: `/api/*` (accounts, backups, sounds, friends, shared packs, challenges, drops) and the share-link
// pages (`/p/<pack>`, `/f/<invite>`, `/c/<creator>`). Railway runs the build of this file (`npm run start`); it
// listens on PORT and reads the server secrets from the environment (see `.env.example`).
import { serve } from "@hono/node-server";

const REQUIRED = ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "AUTH_DATABASE_URL", "BACKUP_DATABASE_URL"];
const missing = REQUIRED.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`Missing environment variables: ${missing.join(", ")}`);
  process.exit(1);
}

// Loaded after the check: the route modules connect to both databases as they are imported.
const { createApp } = await import("./app");

const port = Number(process.env.PORT) || 3000;
const server = serve({ fetch: createApp().fetch, port }, () => console.log(`Stickerê API listening on port ${port}`));

// Railway sends SIGTERM when the service goes to sleep or is redeployed: finish open requests, then exit cleanly.
const SHUTDOWN_GRACE_MS = 5000;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    if ("closeIdleConnections" in server) server.closeIdleConnections();
    setTimeout(() => process.exit(0), SHUTDOWN_GRACE_MS).unref();
  });
}
