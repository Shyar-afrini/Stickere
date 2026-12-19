/**
 * Integration tests for friends and shared packs: the real route handlers and Drizzle queries on two in-memory
 * Postgres databases (PGlite), migrated with the real `drizzle/auth` and `drizzle/backup` migrations, as on Railway.
 * Only the session and the push service are faked.
 */
import { jsonRequest, migrate, request } from "./helpers";

import * as friendsRoute from "@/app/api/friends+api";
import * as friendRoute from "@/app/api/friends/[id]+api";
import * as profileRoute from "@/app/api/profile+api";
import * as reportsRoute from "@/app/api/reports+api";
import * as pushTokenRoute from "@/app/api/push-token+api";
import * as packsRoute from "@/app/api/packs+api";
import * as packRoute from "@/app/api/packs/[id]+api";
import * as stickersRoute from "@/app/api/packs/[id]/stickers+api";
import * as stickerRoute from "@/app/api/packs/[id]/stickers/[stickerId]+api";
import * as imageRoute from "@/app/api/packs/[id]/stickers/[stickerId]/image+api";
import * as soundRoute from "@/app/api/packs/[id]/stickers/[stickerId]/sound+api";
import * as packLink from "@/app/p/[id]+api";
import * as inviteLink from "@/app/f/[code]+api";
import { MAX_SHARED_STICKERS, type SharedPackDetail, type SharedPackSummary } from "@/lib/social/rules";

jest.mock("@/lib/auth/server", () => jest.requireActual("./helpers").authMock());
jest.mock("@/lib/auth/db", () => {
  const { client, db } = jest.requireActual("./helpers").memoryDb();
  return { client, authDb: db };
});
jest.mock("@/lib/backup/server", () => {
  const { client, db } = jest.requireActual("./helpers").memoryDb();
  return { client, backupDb: db };
});
jest.mock("@/lib/push/server", () => ({ notify: jest.fn(async () => {}) }));

type Client = { exec: (sql: string) => Promise<unknown>; close: () => Promise<void> };
const auth = jest.requireMock("@/lib/auth/db") as { client: Client };
const content = jest.requireMock("@/lib/backup/server") as { client: Client };
const { notify } = jest.requireMock("@/lib/push/server") as { notify: jest.Mock };

const PEOPLE = ["ana", "ben", "cat", "dan"];

beforeAll(async () => {
  await migrate(auth.client, "auth");
  await migrate(content.client, "backup");
});

afterAll(async () => {
  await auth.client.close();
  await content.client.close();
});

beforeEach(async () => {
  await auth.client.exec('DELETE FROM "user"; DELETE FROM "report";');
  await content.client.exec('DELETE FROM "sharedPack"; DELETE FROM "backup";');
  for (const id of PEOPLE) {
    await auth.client.exec(
      `INSERT INTO "user" (id, name, email, "emailVerified") VALUES ('${id}', '${id[0].toUpperCase()}${id.slice(1)}', '${id}@example.com', true)`,
    );
  }
  notify.mockClear();
});

// --- helpers -------------------------------------------------------------------------------------------------

const call = async (
  handler: (request: Request, params: Record<string, string>) => Promise<Response> | Response,
  request: Request,
  params: Record<string, string> = {},
) => {
  const response = await handler(request, params);
  const type = response.headers.get("content-type") ?? "";
  const body = type.includes("json") ? await response.json() : await response.text();
  return { status: response.status, body };
};

const profileOf = async (user: string) =>
  (await call(profileRoute.GET, jsonRequest("/api/profile", "GET", user))).body.profile as {
    handle: string;
    inviteCode: string;
  };

const addByHandle = (user: string, handle: string) =>
  call(friendsRoute.POST, jsonRequest("/api/friends", "POST", user, { handle }));
const addByCode = (user: string, code: string) =>
  call(friendsRoute.POST, jsonRequest("/api/friends", "POST", user, { code }));
const act = (user: string, other: string, action: string) =>
  call(friendRoute.POST, jsonRequest(`/api/friends/${other}`, "POST", user, { action }), { id: other });
const friendsOf = async (user: string) =>
  (await call(friendsRoute.GET, jsonRequest("/api/friends", "GET", user))).body as Record<
    "friends" | "incoming" | "outgoing" | "blocked",
    { id: string; handle: string }[]
  >;

const befriend = async (a: string, b: string) => {
  const { inviteCode } = await profileOf(b);
  expect((await addByCode(a, inviteCode)).body).toEqual({ status: "friends" });
};

const webp = () => {
  const bytes = new Uint8Array(64);
  bytes.set(new TextEncoder().encode("RIFF"), 0);
  bytes.set(new TextEncoder().encode("WEBPVP8 "), 8);
  return Buffer.from(bytes).toString("base64");
};
const ogg = (size = 200) => {
  const bytes = new Uint8Array(size);
  bytes.set(new TextEncoder().encode("OggS"), 0);
  return Buffer.from(bytes).toString("base64");
};
const sticker = (extra: Record<string, unknown> = {}) => ({
  name: "Wave",
  emojis: ["👋"],
  mimeType: "image/webp",
  width: 512,
  height: 512,
  image: webp(),
  ...extra,
});

const sharePack = async (user: string, options: Record<string, unknown> = {}) => {
  const out = await call(packsRoute.POST, jsonRequest("/api/packs", "POST", user, { name: "Trip", ...options }));
  expect(out.status).toBe(201);
  return out.body.pack as SharedPackDetail;
};
const addSticker = (user: string, packId: string, body: Record<string, unknown> = sticker()) =>
  call(stickersRoute.POST, jsonRequest(`/api/packs/${packId}/stickers`, "POST", user, body), { id: packId });
const viewPack = (user: string | undefined, packId: string) =>
  call(packRoute.GET, jsonRequest(`/api/packs/${packId}`, "GET", user), { id: packId });
const packsOf = async (user: string) =>
  (await call(packsRoute.GET, jsonRequest("/api/packs", "GET", user))).body.packs as SharedPackSummary[];

// --- profiles ------------------------------------------------------------------------------------------------

describe("profile", () => {
  it("needs a session", async () => {
    expect((await call(profileRoute.GET, jsonRequest("/api/profile", "GET", undefined))).status).toBe(401);
  });

  it("makes a handle from the name and keeps it", async () => {
    const first = await profileOf("ana");
    expect(first.handle).toBe("ana");
    expect(first.inviteCode).toHaveLength(10);
    expect(await profileOf("ana")).toEqual(first);
  });

  it("changes the handle, normalised, and refuses one that is taken or malformed", async () => {
    await profileOf("ben");
    const put = (user: string, handle: string) =>
      call(profileRoute.PUT, jsonRequest("/api/profile", "PUT", user, { handle }));
    expect((await put("ana", "@Ana.Draws")).body.profile.handle).toBe("ana.draws");
    expect((await put("ben", "ana.draws")).status).toBe(409);
    for (const bad of ["ab", "has space", "x".repeat(21), "_start", "dots..twice", "emoji😀"]) {
      expect((await put("ben", bad)).status).toBe(400);
    }
  });
});

// --- friends -------------------------------------------------------------------------------------------------

describe("friends", () => {
  it("sends a request by handle, which the other person accepts", async () => {
    const ben = await profileOf("ben");
    expect((await addByHandle("ana", `@${ben.handle}`)).body).toEqual({ status: "requested" });
    expect(notify).toHaveBeenCalledWith(["ben"], expect.objectContaining({ title: "Friend request", url: "/friends" }));

    expect((await friendsOf("ana")).outgoing.map((p) => p.id)).toEqual(["ben"]);
    expect((await friendsOf("ben")).incoming.map((p) => p.id)).toEqual(["ana"]);

    expect((await act("ben", "ana", "accept")).body).toEqual({ status: "friends" });
    expect((await friendsOf("ana")).friends.map((p) => p.id)).toEqual(["ben"]);
    expect((await friendsOf("ben")).friends.map((p) => p.id)).toEqual(["ana"]);
    expect(notify).toHaveBeenLastCalledWith(["ana"], expect.objectContaining({ title: "Friend request accepted" }));
  });

  it("never shows an email address", async () => {
    await befriend("ana", "ben");
    expect(JSON.stringify(await friendsOf("ana"))).not.toContain("@example.com");
  });

  it("accepts straight away when both asked each other", async () => {
    const ana = await profileOf("ana");
    const ben = await profileOf("ben");
    await addByHandle("ana", ben.handle);
    expect((await addByHandle("ben", ana.handle)).body).toEqual({ status: "friends" });
  });

  it("asking twice is not a second request", async () => {
    const ben = await profileOf("ben");
    await addByHandle("ana", ben.handle);
    expect((await addByHandle("ana", ben.handle)).body).toEqual({ status: "requested" });
    expect((await friendsOf("ben")).incoming).toHaveLength(1);
  });

  it("an invite link makes friends at once", async () => {
    await befriend("ana", "ben");
    expect((await friendsOf("ben")).friends.map((p) => p.id)).toEqual(["ana"]);
  });

  it("refuses yourself, unknown handles and bad codes", async () => {
    const ana = await profileOf("ana");
    expect((await addByHandle("ana", ana.handle)).status).toBe(400);
    expect((await addByCode("ana", ana.inviteCode)).status).toBe(400);
    expect((await addByHandle("ana", "nobody_here")).status).toBe(404);
    expect((await addByCode("ana", "!!")).status).toBe(404);
    expect((await addByCode("ana", "abcdefghjk")).status).toBe(404);
    expect((await call(friendsRoute.POST, jsonRequest("/api/friends", "POST", "ana", {}))).status).toBe(400);
  });

  it("declines, cancels and removes", async () => {
    const ben = await profileOf("ben");
    await addByHandle("ana", ben.handle);
    expect((await act("ana", "ben", "accept")).status).toBe(404); // only the one asked can accept
    expect((await act("ben", "ana", "decline")).body).toEqual({ status: "none" });
    expect((await friendsOf("ana")).outgoing).toEqual([]);

    await addByHandle("ana", ben.handle);
    expect((await act("ana", "ben", "cancel")).body).toEqual({ status: "none" });
    expect((await friendsOf("ben")).incoming).toEqual([]);

    await befriend("ana", "ben");
    expect((await act("ben", "ana", "remove")).body).toEqual({ status: "none" });
    expect((await friendsOf("ana")).friends).toEqual([]);
    expect((await act("ben", "ana", "remove")).status).toBe(404);
  });

  it("rejects unknown actions and acting on yourself", async () => {
    expect((await act("ana", "ben", "hug")).status).toBe(400);
    expect((await act("ana", "ana", "block")).status).toBe(400);
  });
});

// --- blocking and reporting ----------------------------------------------------------------------------------

describe("blocking", () => {
  it("ends the friendship and hides each person from the other", async () => {
    await befriend("ana", "ben");
    const pack = await sharePack("ben");
    expect((await act("ana", "ben", "block")).body).toEqual({ status: "blocked" });

    expect((await friendsOf("ana")).friends).toEqual([]);
    expect((await friendsOf("ana")).blocked.map((p) => p.id)).toEqual(["ben"]);
    // Neither side can find the other again, by handle or by invite, and blocking looks like "not found".
    const ana = await profileOf("ana");
    const ben = await profileOf("ben");
    expect((await addByHandle("ben", ana.handle)).status).toBe(404);
    expect((await addByCode("ben", ana.inviteCode)).status).toBe(404);
    expect((await addByHandle("ana", ben.handle)).status).toBe(404);
    expect((await viewPack("ana", pack.id)).status).toBe(404);
  });

  it("hides even a public pack from someone blocked", async () => {
    const pack = await sharePack("ben", { visibility: "public" });
    expect((await viewPack("cat", pack.id)).status).toBe(200);
    await act("ben", "cat", "block");
    expect((await viewPack("cat", pack.id)).status).toBe(404);
  });

  it("unblocks", async () => {
    await act("ana", "ben", "block");
    expect((await act("ana", "ben", "unblock")).body).toEqual({ status: "none" });
    expect((await act("ana", "ben", "unblock")).status).toBe(404);
    const ben = await profileOf("ben");
    expect((await addByHandle("ana", ben.handle)).body).toEqual({ status: "requested" });
  });

  it("can't block someone who doesn't exist", async () => {
    expect((await act("ana", "ghost", "block")).status).toBe(404);
  });
});

describe("reports", () => {
  const send = (user: string | undefined, body: unknown) =>
    call(reportsRoute.POST, jsonRequest("/api/reports", "POST", user, body));

  it("stores a report for review", async () => {
    expect((await send("ana", { kind: "pack", targetId: "abc", reason: "Spam" })).status).toBe(201);
    expect((await send(undefined, { kind: "pack", targetId: "abc", reason: "Spam" })).status).toBe(401);
  });

  it("refuses an incomplete report", async () => {
    expect((await send("ana", { kind: "pack", targetId: "abc" })).status).toBe(400);
    expect((await send("ana", { kind: "planet", targetId: "abc", reason: "Spam" })).status).toBe(400);
    expect((await send("ana", { kind: "user", targetId: "", reason: "Spam" })).status).toBe(400);
  });

  it("limits reports per day", async () => {
    for (let i = 0; i < 20; i++) await send("ana", { kind: "user", targetId: `u${i}`, reason: "Spam" });
    expect((await send("ana", { kind: "user", targetId: "one-more", reason: "Spam" })).status).toBe(429);
  });
});

describe("push tokens", () => {
  it("accepts an Expo token and refuses anything else", async () => {
    const put = (token: string, platform = "ios") =>
      call(pushTokenRoute.PUT, jsonRequest("/api/push-token", "PUT", "ana", { token, platform }));
    expect((await put("ExponentPushToken[abc-123]")).status).toBe(200);
    expect((await put("ExponentPushToken[abc-123]", "android")).status).toBe(200);
    expect((await put("not a token")).status).toBe(400);
    expect((await put("ExponentPushToken[abc]", "windows")).status).toBe(400);
    expect(
      (await call(pushTokenRoute.DELETE, jsonRequest("/api/push-token", "DELETE", "ana", { token: "ExponentPushToken[abc-123]" })))
        .status,
    ).toBe(200);
  });
});

// --- shared packs --------------------------------------------------------------------------------------------

describe("shared packs", () => {
  it("are for friends by default", async () => {
    await befriend("ana", "ben");
    const pack = await sharePack("ana");
    expect(pack).toMatchObject({ visibility: "friends", friendsCanAdd: false, isMine: true, canAdd: true });
    expect((await viewPack("ben", pack.id)).status).toBe(200);
    expect((await viewPack("cat", pack.id)).status).toBe(404);
    expect((await viewPack(undefined, pack.id)).status).toBe(404);
  });

  it("can be opened to anyone with the link", async () => {
    const pack = await sharePack("ana", { visibility: "public" });
    expect((await viewPack(undefined, pack.id)).status).toBe(200);
    expect((await viewPack("cat", pack.id)).body.pack.canAdd).toBe(false);
  });

  it("lists my packs and my friends' packs, not strangers'", async () => {
    await befriend("ana", "ben");
    const mine = await sharePack("ana", { name: "Mine" });
    const friends = await sharePack("ben", { name: "Ben's" });
    await sharePack("cat", { name: "Stranger", visibility: "public" });
    const listed = await packsOf("ana");
    expect(listed.map((pack) => pack.id).sort()).toEqual([mine.id, friends.id].sort());
    expect(listed.find((pack) => pack.id === friends.id)?.owner).toMatchObject({ id: "ben", name: "Ben" });
  });

  it("refuses a pack with no name", async () => {
    expect((await call(packsRoute.POST, jsonRequest("/api/packs", "POST", "ana", { name: "  " }))).status).toBe(400);
    expect((await call(packsRoute.POST, jsonRequest("/api/packs", "POST", "ana", { name: "x".repeat(61) }))).status).toBe(400);
  });

  it("takes the owner's stickers with sound, and serves the files to friends only", async () => {
    await befriend("ana", "ben");
    const pack = await sharePack("ana");
    const added = await addSticker("ana", pack.id, sticker({ sound: ogg(), soundDurationMs: 3000 }));
    expect(added.status).toBe(201);
    const stickerId = added.body.sticker.id as string;
    expect(added.body.pack.stickerCount).toBe(1);
    expect(added.body.pack.coverStickerId).toBe(stickerId);

    const params = { id: pack.id, stickerId };
    const image = await imageRoute.GET(request(`/x`, { user: "ben" }), params);
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/webp");
    expect(image.headers.get("cache-control")).toContain("private");
    const sound = await soundRoute.GET(request(`/x`, { user: "ben" }), params);
    expect(sound.headers.get("content-type")).toBe("audio/ogg");
    expect((await imageRoute.GET(request(`/x`, { user: "cat" }), params)).status).toBe(404);
    expect((await imageRoute.GET(request(`/x`), params)).status).toBe(404);
  });

  it("lets friends add only when the owner allows it", async () => {
    await befriend("ana", "ben");
    const pack = await sharePack("ana");
    expect((await addSticker("ben", pack.id)).status).toBe(403);
    expect((await addSticker("cat", pack.id)).status).toBe(404);

    await call(packRoute.PATCH, jsonRequest(`/api/packs/${pack.id}`, "PATCH", "ana", { friendsCanAdd: true }), {
      id: pack.id,
    });
    const added = await addSticker("ben", pack.id);
    expect(added.status).toBe(201);
    expect(added.body.sticker.author).toMatchObject({ id: "ben", name: "Ben" });
    expect(notify).toHaveBeenCalledWith(["ana"], expect.objectContaining({ url: `/shared/${pack.id}` }));
    // A public pack still only takes stickers from friends.
    await call(packRoute.PATCH, jsonRequest(`/api/packs/${pack.id}`, "PATCH", "ana", { visibility: "public" }), {
      id: pack.id,
    });
    expect((await addSticker("cat", pack.id)).status).toBe(403);
  });

  it("credits a remix and tells the original author", async () => {
    await befriend("ana", "ben");
    const original = await sharePack("ana");
    const first = await addSticker("ana", original.id);
    const remixes = await sharePack("ben", { name: "Remixes" });
    const remix = await addSticker("ben", remixes.id, sticker({ remixOf: first.body.sticker.id }));
    expect(remix.body.sticker.remixOf).toMatchObject({ id: "ana", name: "Ana" });
    expect(notify).toHaveBeenCalledWith(["ana"], expect.objectContaining({ title: "Your sticker was remixed" }));
  });

  it("drops the credit for a sticker the remixer can't see", async () => {
    const hidden = await sharePack("cat");
    const first = await addSticker("cat", hidden.id);
    const pack = await sharePack("ben");
    const remix = await addSticker("ben", pack.id, sticker({ remixOf: first.body.sticker.id }));
    expect(remix.body.sticker.remixOf).toBeNull();
  });

  it("checks every file it is given", async () => {
    const pack = await sharePack("ana");
    const bad = async (extra: Record<string, unknown>) => (await addSticker("ana", pack.id, sticker(extra))).status;
    expect(await bad({ mimeType: "image/svg+xml" })).toBe(400);
    expect(await bad({ mimeType: "image/png" })).toBe(400); // WebP bytes, PNG label
    expect(await bad({ image: "not base64!" })).toBe(400);
    expect(await bad({ width: 0 })).toBe(400);
    expect(await bad({ sound: Buffer.from("ID3 mp3 file").toString("base64"), soundDurationMs: 1000 })).toBe(400);
    expect(await bad({ sound: ogg(), soundDurationMs: 0 })).toBe(400);
    expect(await bad({ sound: ogg(), soundDurationMs: 10_001 })).toBe(413);
    expect(await bad({ sound: ogg(257 * 1024), soundDurationMs: 1000 })).toBe(413);
    expect((await viewPack("ana", pack.id)).body.pack.stickers).toEqual([]);
  });

  it("keeps only the first three emojis and a short name", async () => {
    const pack = await sharePack("ana");
    const out = await addSticker("ana", pack.id, sticker({ emojis: ["1️⃣", "2️⃣", "3️⃣", "4️⃣"], name: "n".repeat(100) }));
    expect(out.body.sticker.emojis).toHaveLength(3);
    expect(out.body.sticker.name).toHaveLength(60);
  });

  it("stops at WhatsApp's 30 stickers", async () => {
    const pack = await sharePack("ana");
    for (let i = 0; i < MAX_SHARED_STICKERS; i++) expect((await addSticker("ana", pack.id)).status).toBe(201);
    expect((await addSticker("ana", pack.id)).status).toBe(409);
    const positions = (await viewPack("ana", pack.id)).body.pack.stickers.map((s: { position: number }) => s.position);
    expect(positions).toEqual([...Array(MAX_SHARED_STICKERS).keys()]);
  });

  it("lets the owner remove any sticker and a friend only their own", async () => {
    await befriend("ana", "ben");
    const pack = await sharePack("ana", { friendsCanAdd: true });
    const owners = (await addSticker("ana", pack.id)).body.sticker.id;
    const friends = (await addSticker("ben", pack.id)).body.sticker.id;
    const remove = (user: string, stickerId: string) =>
      call(stickerRoute.DELETE, jsonRequest("/x", "DELETE", user), { id: pack.id, stickerId });
    expect((await remove("ben", owners)).status).toBe(404);
    expect((await remove("ben", friends)).status).toBe(200);
    expect((await remove("ana", owners)).status).toBe(200);
  });

  it("only the owner changes or deletes a pack, and deleting removes its stickers", async () => {
    await befriend("ana", "ben");
    const pack = await sharePack("ana");
    const stickerId = (await addSticker("ana", pack.id)).body.sticker.id;
    const patch = (user: string, body: unknown) =>
      call(packRoute.PATCH, jsonRequest("/x", "PATCH", user, body), { id: pack.id });
    expect((await patch("ben", { name: "Mine now" })).status).toBe(404);
    expect((await patch("ana", { visibility: "everyone" })).status).toBe(400);
    expect((await patch("ana", { name: "Summer" })).body.pack.name).toBe("Summer");

    expect((await call(packRoute.DELETE, jsonRequest("/x", "DELETE", "ben"), { id: pack.id })).status).toBe(404);
    expect((await call(packRoute.DELETE, jsonRequest("/x", "DELETE", "ana"), { id: pack.id })).status).toBe(200);
    expect((await viewPack("ana", pack.id)).status).toBe(404);
    expect((await imageRoute.GET(request("/x", { user: "ana" }), { id: pack.id, stickerId })).status).toBe(404);
  });

  it("losing a friend loses their friends-only packs", async () => {
    await befriend("ana", "ben");
    const pack = await sharePack("ben");
    await act("ana", "ben", "remove");
    expect((await viewPack("ana", pack.id)).status).toBe(404);
    expect(await packsOf("ana")).toEqual([]);
  });
});

// --- link pages ----------------------------------------------------------------------------------------------

describe("link pages", () => {
  it("shows a public pack's stickers, escaped", async () => {
    const pack = await sharePack("ana", { visibility: "public", name: "<script>alert(1)</script>" });
    await addSticker("ana", pack.id);
    const page = await call(packLink.GET, request(`/p/${pack.id}`), { id: pack.id });
    expect(page.status).toBe(200);
    expect(page.body).toContain(`stickere://shared/${pack.id}`);
    expect(page.body).toContain("<img");
    expect(page.body).not.toContain("<script>alert");
    expect(page.body).toContain("&#60;script&#62;");
  });

  it("names nothing about a friends-only pack", async () => {
    const pack = await sharePack("ana", { name: "Secret trip" });
    await addSticker("ana", pack.id);
    const page = await call(packLink.GET, request(`/p/${pack.id}`), { id: pack.id });
    expect(page.body).not.toContain("Secret trip");
    expect(page.body).not.toContain("<img");
    expect(page.body).toContain(`stickere://shared/${pack.id}`);
    expect((await call(packLink.GET, request("/p/nope"), { id: "nope" })).status).toBe(404);
  });

  it("an invite link names the inviter by handle only", async () => {
    const ana = await profileOf("ana");
    const page = await call(inviteLink.GET, request(`/f/${ana.inviteCode}`), { code: ana.inviteCode });
    expect(page.body).toContain(`@${ana.handle}`);
    expect(page.body).toContain(`stickere://friend/${ana.inviteCode}`);
    expect(page.body).not.toContain("example.com");
    expect((await call(inviteLink.GET, request("/f/zzzzzzzzzz"), { code: "zzzzzzzzzz" })).status).toBe(404);
  });
});
