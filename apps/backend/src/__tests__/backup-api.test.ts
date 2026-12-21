/**
 * Integration tests for /api/backup and /api/backup/[id]: the real route handlers and Drizzle queries against an
 * in-memory Postgres (PGlite) migrated with the real `drizzle/backup` migrations. Only the session is faked.
 */
import { encodeBackup, BACKUP_VERSION, MAX_BACKUP_BYTES, type BackupManifest } from "@stickere/shared/backup/format";

import { request } from "./helpers";

import * as listRoute from "@/routes/api/backup";
import * as itemRoute from "@/routes/api/backup/[id]";

jest.mock("@/lib/auth/server", () => jest.requireActual("./helpers").authMock());
jest.mock("@/lib/backup/server", () => {
  const { PGlite } = jest.requireActual("@electric-sql/pglite");
  const { drizzle } = jest.requireActual("drizzle-orm/pglite");
  const client = new PGlite();
  return { client, backupDb: drizzle(client) };
});

const db = jest.requireMock("@/lib/backup/server") as {
  client: {
    exec: (sql: string) => Promise<unknown>;
    query: (sql: string) => Promise<{ rows: unknown[] }>;
    close: () => Promise<void>;
  };
};

beforeAll(async () => {
  const { readFileSync, readdirSync } = jest.requireActual<typeof import("node:fs")>("node:fs");
  const { join } = jest.requireActual<typeof import("node:path")>("node:path");
  const dir = join(__dirname, "../../drizzle/backup");
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql")).sort()) {
    await db.client.exec(readFileSync(join(dir, file), "utf8").replaceAll("--> statement-breakpoint", ""));
  }
});

afterAll(() => db.client.close());

beforeEach(async () => {
  await db.client.exec('DELETE FROM "backup"');
});

function library(packs = 1, stickers = 2) {
  const image = new TextEncoder().encode("image bytes");
  const manifest: BackupManifest = {
    version: BACKUP_VERSION,
    createdAt: Date.now(),
    packs: Array.from({ length: packs }, (_, id) => ({ id })) as unknown as BackupManifest["packs"],
    stickers: Array.from({ length: stickers }, (_, id) => ({ id })) as unknown as BackupManifest["stickers"],
    tags: [],
    stickerTags: [],
    files: [{ path: "stickers/a.webp", size: image.length }],
  };
  return encodeBackup(manifest, [image]);
}

const upload = (user: string | undefined, body: Uint8Array, headers?: Record<string, string>) =>
  listRoute.POST(request("/api/backup", { method: "POST", user, body, headers }));

describe("signed out", () => {
  it("refuses every route with 401", async () => {
    expect((await listRoute.GET(request("/api/backup"))).status).toBe(401);
    expect((await upload(undefined, library())).status).toBe(401);
    expect((await itemRoute.GET(request("/api/backup/x"), { id: "x" })).status).toBe(401);
    expect((await itemRoute.DELETE(request("/api/backup/x", { method: "DELETE" }), { id: "x" })).status).toBe(401);
  });
});

describe("upload, list, download, delete", () => {
  it("stores a backup with the counts from its manifest", async () => {
    const response = await upload("ana", library(3, 12));
    expect(response.status).toBe(201);
    const { backup } = await response.json();
    expect(backup).toMatchObject({ packCount: 3, stickerCount: 12, size: library(3, 12).length });
    expect(backup.fileName).toMatch(/^stickere-\d{4}-\d{2}-\d{2}\.backup$/);
    expect(backup).not.toHaveProperty("data");
  });

  it("downloads exactly the bytes that were uploaded", async () => {
    const bytes = library();
    const { backup } = await (await upload("ana", bytes)).json();
    const download = await itemRoute.GET(request(`/api/backup/${backup.id}`, { user: "ana" }), { id: backup.id });
    expect(download.status).toBe(200);
    expect(download.headers.get("content-disposition")).toContain(backup.fileName);
    expect(Array.from(new Uint8Array(await download.arrayBuffer()))).toEqual(Array.from(bytes));
  });

  it("lists only the caller's backups, newest first", async () => {
    await upload("ana", library(1));
    await upload("ben", library(2));
    await upload("ana", library(3));
    const { backups } = await (await listRoute.GET(request("/api/backup", { user: "ana" }))).json();
    expect(backups.map((entry: { packCount: number }) => entry.packCount)).toEqual([3, 1]);
  });

  it("keeps only the five newest backups per person", async () => {
    for (let i = 1; i <= 7; i++) await upload("ana", library(i));
    await upload("ben", library(99));
    const { backups } = await (await listRoute.GET(request("/api/backup", { user: "ana" }))).json();
    expect(backups.map((entry: { packCount: number }) => entry.packCount)).toEqual([7, 6, 5, 4, 3]);
    const ben = await (await listRoute.GET(request("/api/backup", { user: "ben" }))).json();
    expect(ben.backups).toHaveLength(1);
  });

  it("deletes a backup once, then answers 404", async () => {
    const { backup } = await (await upload("ana", library())).json();
    const remove = () =>
      itemRoute.DELETE(request(`/api/backup/${backup.id}`, { method: "DELETE", user: "ana" }), { id: backup.id });
    expect((await remove()).status).toBe(200);
    expect((await remove()).status).toBe(404);
  });
});

describe("another person's backup", () => {
  it("can't be downloaded or deleted, and looks like it doesn't exist", async () => {
    const { backup } = await (await upload("ana", library())).json();
    const asBen = { user: "ben" };
    expect((await itemRoute.GET(request(`/api/backup/${backup.id}`, asBen), { id: backup.id })).status).toBe(404);
    expect(
      (await itemRoute.DELETE(request(`/api/backup/${backup.id}`, { ...asBen, method: "DELETE" }), { id: backup.id }))
        .status,
    ).toBe(404);
    const { backups } = await (await listRoute.GET(request("/api/backup", { user: "ana" }))).json();
    expect(backups).toHaveLength(1);
  });
});

describe("bad uploads", () => {
  it("refuses a file that isn't a backup with 400", async () => {
    const response = await upload("ana", new TextEncoder().encode("definitely not a backup file"));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "INVALID_BACKUP" });
  });

  it("refuses a backup whose manifest is damaged JSON with 400, not a server error", async () => {
    const bytes = library();
    // The manifest starts after the 20-byte header; without its opening brace it is no longer JSON.
    bytes[20] = "x".charCodeAt(0);
    expect((await upload("ana", bytes)).status).toBe(400);
  });

  it("refuses an upload that declares more than the limit before reading it", async () => {
    const response = await upload("ana", library(), { "content-length": String(MAX_BACKUP_BYTES + 1) });
    expect(response.status).toBe(413);
  });

  it("stores nothing after a refused upload", async () => {
    await upload("ana", new Uint8Array([1, 2, 3]));
    const { rows } = await db.client.query('SELECT count(*)::int AS n FROM "backup"');
    expect(rows).toEqual([{ n: 0 }]);
  });
});
