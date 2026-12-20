// Serves the app's API routes (/api/auth, /api/backup, /api/friends, /api/packs, ...) and share-link pages from the server build made by `npm run server:build`.
// Railway runs this with `npm run server:start`; it listens on PORT and reads the server secrets from the
// environment (see .env.example). It never serves the native app.
// CommonJS on purpose: expo-server's ES module build can't be loaded by Node directly.
const { createServer } = require("node:http");
const path = require("node:path");

const { createRequestHandler } = require("expo-server/adapter/http");

// The project root is where package.json is, next to the `dist` folder the build writes.
const build = path.join(path.dirname(require.resolve("../package.json")), "dist", "server");

const REQUIRED = ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "AUTH_DATABASE_URL", "BACKUP_DATABASE_URL"];
const missing = REQUIRED.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`Missing environment variables: ${missing.join(", ")}`);
  process.exit(1);
}

const handle = createRequestHandler({ build });

const server = createServer((req, res) => {
  // Railway's health check: answers without touching either database.
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("ok");
    return;
  }
  // Only the API and the share-link pages (/p/<pack>, /f/<invite>, /c/<creator>) are public; the web build of the screens is not
  // part of the product.
  if (!/^\/(api|p|f|c)\//.test(req.url ?? "")) {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found");
    return;
  }
  handle(req, res, (error) => {
    if (error) console.error(error);
    if (!res.headersSent) res.writeHead(error ? 500 : 404);
    res.end();
  });
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => console.log(`Stickerê API listening on port ${port}`));

// Railway sends SIGTERM when the service goes to sleep or is redeployed: finish open requests, then exit cleanly.
const SHUTDOWN_GRACE_MS = 5000;
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), SHUTDOWN_GRACE_MS).unref();
  });
}
