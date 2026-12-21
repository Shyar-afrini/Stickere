/** Requests as the app sends them; `user` stands in for the signed-in session (see the auth mock). */
export function request(
  path: string,
  init: { method?: string; body?: Uint8Array; user?: string; headers?: Record<string, string> } = {},
) {
  return new Request(`http://localhost${path}`, {
    method: init.method ?? "GET",
    body: init.body as BodyInit | undefined,
    headers: {
      ...(init.user ? { "x-test-user": init.user } : {}),
      ...(init.body ? { "content-type": "application/octet-stream" } : {}),
      ...init.headers,
    },
  });
}

/** Replaces `@/lib/auth/server`: the request's `x-test-user` header is the signed-in user, none means signed out. */
export const authMock = () => ({
  getRequestUser: async (req: Request) => {
    const id = req.headers.get("x-test-user");
    // The display name is the id with a capital, so "ana" is "Ana". Ids starting with "old" are accounts made long
    // ago; everyone else signed up just now.
    if (!id) return null;
    const createdAt = id.startsWith("old") ? new Date("2020-01-01T00:00:00Z") : new Date();
    return { id, name: id[0].toUpperCase() + id.slice(1), createdAt };
  },
});

/** A JSON request as the app sends it. */
export const jsonRequest = (path: string, method: string, user: string | undefined, body?: unknown) =>
  new Request(`http://localhost${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { ...(user ? { "x-test-user": user } : {}), "content-type": "application/json" },
  });

/** Runs every migration in `drizzle/<name>` on a PGlite database, in order. */
export async function migrate(client: { exec: (sql: string) => Promise<unknown> }, name: string) {
  const { readFileSync, readdirSync } = jest.requireActual<typeof import("node:fs")>("node:fs");
  const { join } = jest.requireActual<typeof import("node:path")>("node:path");
  const dir = join(__dirname, "../../drizzle", name);
  for (const file of readdirSync(dir).filter((entry) => entry.endsWith(".sql")).sort()) {
    await client.exec(readFileSync(join(dir, file), "utf8").replaceAll("--> statement-breakpoint", ""));
  }
}

/** An in-memory Postgres and Drizzle on it, for `jest.mock` factories. */
export function memoryDb() {
  const { PGlite } = jest.requireActual("@electric-sql/pglite");
  const { drizzle } = jest.requireActual("drizzle-orm/pglite");
  const client = new PGlite();
  return { client, db: drizzle(client) };
}
