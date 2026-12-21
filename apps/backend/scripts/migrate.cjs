// Runs the Auth and Backups migrations before each Railway deploy (`npm run migrate --workspace=@stickere/backend`,
// so the working folder is apps/backend).
// Railway's Postgres services sleep when idle and the first connection can fail while they wake,
// so each migration is tried a few times before the deploy is failed.
const { execSync } = require("node:child_process");

const CONFIGS = ["drizzle.auth.config.ts", "drizzle.backup.config.ts"];
const ATTEMPTS = 4;
const WAIT_MS = 10_000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function migrate(config) {
  for (let attempt = 1; ; attempt++) {
    try {
      execSync(`npx drizzle-kit migrate --config ${config}`, { stdio: "inherit" });
      return;
    } catch (error) {
      if (attempt >= ATTEMPTS) throw error;
      console.warn(`${config}: attempt ${attempt} failed, retrying in ${WAIT_MS / 1000}s (database may be waking)`);
      await sleep(WAIT_MS);
    }
  }
}

(async () => {
  for (const config of CONFIGS) await migrate(config);
})().catch(() => process.exit(1));
