import { readdirSync, readFileSync } from "node:fs";
import { request as httpRequest, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { PGlite } from "@electric-sql/pglite";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { drizzle } from "drizzle-orm/pglite";
import { vi, type Mock } from "vitest";

import { AppModule } from "@/app.module";
import { configureApp } from "@/app.setup";
import type { SessionUser } from "@/common/session-user";
import { AUTH_DB, BACKUP_DB, type Database } from "@/database/database.tokens";
import { AuthService } from "@/modules/auth/auth.service";
import { PushService } from "@/modules/push/push.service";

/** Requests as the app sends them; `user` stands in for the signed-in session (see `testApi`). */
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

/** A JSON request as the app sends it. */
export const jsonRequest = (path: string, method: string, user: string | undefined, body?: unknown) =>
  new Request(`http://localhost${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { ...(user ? { "x-test-user": user } : {}), "content-type": "application/json" },
  });

/**
 * The session for tests: the request's `x-test-user` header is the signed-in user, none means signed out. The display
 * name is the id with a capital, so "ana" is "Ana". Ids starting with "old" are accounts made long ago; everyone else
 * signed up just now.
 */
function testUser(headers: Headers): SessionUser | null {
  const id = headers.get("x-test-user");
  if (!id) return null;
  const createdAt = id.startsWith("old") ? new Date("2020-01-01T00:00:00Z") : new Date();
  return { id, name: id[0].toUpperCase() + id.slice(1), createdAt };
}

/** Runs every migration in `drizzle/<name>` on a PGlite database, in order. */
export async function migrate(client: { exec: (sql: string) => Promise<unknown> }, name: string) {
  const dir = fileURLToPath(new URL(`../../drizzle/${name}`, import.meta.url));
  for (const file of readdirSync(dir).filter((entry) => entry.endsWith(".sql")).sort()) {
    await client.exec(readFileSync(join(dir, file), "utf8").replaceAll("--> statement-breakpoint", ""));
  }
}

let baseUrl: string | null = null;

/**
 * The real Nest app (every module, controller, guard and service) on two in-memory Postgres databases (PGlite).
 * Only the session (`AuthService`) and push notifications (`PushService`) are faked. Migrate the databases in
 * `beforeAll`, then `start()`; `stop()` closes the app and both databases.
 */
export function testApi() {
  const auth = { client: new PGlite() };
  const content = { client: new PGlite() };
  const notify: Mock<PushService["notify"]> = vi.fn(async () => {});
  let app: INestApplication | null = null;

  return {
    auth,
    content,
    notify,
    async start() {
      const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(AUTH_DB)
        .useValue(drizzle(auth.client) as unknown as Database)
        .overrideProvider(BACKUP_DB)
        .useValue(drizzle(content.client) as unknown as Database)
        .overrideProvider(AuthService)
        .useValue({
          getUser: async (headers: Headers) => testUser(headers),
          handle: async () => Response.json({ error: "NOT_IN_TESTS" }, { status: 501 }),
        })
        .overrideProvider(PushService)
        .useValue({ notify })
        .compile();
      app = configureApp(moduleRef.createNestApplication({ bodyParser: false, logger: false }));
      await app.listen(0, "127.0.0.1");
      const { port } = app.getHttpServer().address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${port}`;
    },
    async stop() {
      await app?.close();
      baseUrl = null;
      await auth.client.close();
      await content.client.close();
    },
  };
}

/**
 * Sends a test request to the running app, headers exactly as given (a declared Content-Length included), and
 * answers as a web `Response`.
 */
async function send(method: string, path: string, init: Request): Promise<Response> {
  if (!baseUrl) throw new Error("Call testApi().start() in beforeAll first.");
  const body = init.body ? Buffer.from(await init.arrayBuffer()) : null;
  const headers: Record<string, string> = Object.fromEntries(init.headers);
  if (body && !headers["content-length"]) headers["content-length"] = String(body.length);
  return new Promise((resolve, reject) => {
    const req = httpRequest(`${baseUrl}${path}`, { method, headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => {
        const status = res.statusCode ?? 500;
        const data = Buffer.concat(chunks);
        resolve(new Response(status === 204 || status === 304 ? null : data, { status, headers: toHeaders(res.headers) }));
      });
      res.on("error", reject);
    });
    // The server may answer (413) before reading a body it refuses: that is not an error here.
    req.on("error", (error: NodeJS.ErrnoException) => (error.code === "EPIPE" ? undefined : reject(error)));
    req.end(body ?? undefined);
  });
}

function toHeaders(incoming: IncomingHttpHeaders) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(incoming)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item);
  }
  return headers;
}

type Handler = (request: Request, params?: Record<string, string>) => Promise<Response>;

/**
 * One URL of the API, for tests: `route("/api/packs/:id").GET(request, { id })`. The request's own path is not
 * used (only its query string, method-independent headers and body), so tests read like calls to one route.
 */
export function route(template: string): Record<"GET" | "POST" | "PUT" | "PATCH" | "DELETE", Handler> {
  const handler =
    (method: string): Handler =>
    (request, params = {}) => {
      const path = template.replace(/:(\w+)/g, (_match, name: string) => {
        if (params[name] === undefined) throw new Error(`Missing route param "${name}" for ${template}`);
        return encodeURIComponent(params[name]);
      });
      return send(method, path + new URL(request.url).search, request);
    };
  return {
    GET: handler("GET"),
    POST: handler("POST"),
    PUT: handler("PUT"),
    PATCH: handler("PATCH"),
    DELETE: handler("DELETE"),
  };
}
