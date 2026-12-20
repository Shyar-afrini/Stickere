/**
 * Integration tests for the growth features (weekly challenges, creator pages and Discover, invite rewards, sticker
 * drops): the real route handlers on two in-memory Postgres databases (PGlite) with the real migrations, as in
 * `social-api.test.ts`. Only the session and the push service are faked.
 */
import { jsonRequest, migrate, request } from "./helpers";

import * as friendsRoute from "@/app/api/friends+api";
import * as friendRoute from "@/app/api/friends/[id]+api";
import * as profileRoute from "@/app/api/profile+api";
import * as reportsRoute from "@/app/api/reports+api";
import * as packsRoute from "@/app/api/packs+api";
import * as packRoute from "@/app/api/packs/[id]+api";
import * as stickersRoute from "@/app/api/packs/[id]/stickers+api";
import * as savesRoute from "@/app/api/packs/[id]/saves+api";
import * as challengesRoute from "@/app/api/challenges+api";
import * as entriesRoute from "@/app/api/challenges/entries+api";
import * as entryRoute from "@/app/api/challenges/entries/[id]+api";
import * as voteRoute from "@/app/api/challenges/entries/[id]/vote+api";
import * as entryImageRoute from "@/app/api/challenges/entries/[id]/image+api";
import * as creatorRoute from "@/app/api/creators/[handle]+api";
import * as discoverRoute from "@/app/api/discover+api";
import * as dropsRoute from "@/app/api/drops+api";
import * as dropRoute from "@/app/api/drops/[id]+api";
import * as collectRoute from "@/app/api/drops/[id]/collect+api";
import * as dropImageRoute from "@/app/api/drops/[id]/image+api";
import * as creatorLink from "@/app/c/[handle]+api";
import {
  HIDE_AFTER_REPORTS,
  MAX_ACTIVE_DROPS,
  previousWeek,
  weekKey,
  type ChallengeState,
} from "@/lib/social/growth";
import type { SharedPackDetail, SharedPackSummary } from "@/lib/social/rules";

jest.mock("@/lib/auth/server", () =>
  jest.requireActual("./helpers").authMock(),
);
jest.mock("@/lib/auth/db", () => {
  const { client, db } = jest.requireActual("./helpers").memoryDb();
  return { client, authDb: db };
});
jest.mock("@/lib/backup/server", () => {
  const { client, db } = jest.requireActual("./helpers").memoryDb();
  return { client, backupDb: db };
});
jest.mock("@/lib/push/server", () => ({ notify: jest.fn(async () => {}) }));

type Client = {
  exec: (sql: string) => Promise<unknown>;
  close: () => Promise<void>;
};
const auth = jest.requireMock("@/lib/auth/db") as { client: Client };
const content = jest.requireMock("@/lib/backup/server") as { client: Client };
const { notify } = jest.requireMock("@/lib/push/server") as {
  notify: jest.Mock;
};

const PEOPLE = ["ana", "ben", "cat", "dan", "eve", "oldfred"];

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
  await content.client.exec(
    'DELETE FROM "sharedPack"; DELETE FROM "challengeEntry"; DELETE FROM "stickerDrop"; DELETE FROM "backup";',
  );
  for (const id of PEOPLE) {
    await auth.client.exec(
      `INSERT INTO "user" (id, name, email, "emailVerified") VALUES ('${id}', '${id[0].toUpperCase()}${id.slice(1)}', '${id}@example.com', true)`,
    );
  }
  notify.mockClear();
});

// --- helpers -------------------------------------------------------------------------------------------------

const call = async (
  handler: (
    request: Request,
    params: Record<string, string>,
  ) => Promise<Response> | Response,
  request: Request,
  params: Record<string, string> = {},
) => {
  const response = await handler(request, params);
  const type = response.headers.get("content-type") ?? "";
  const body = type.includes("json")
    ? await response.json()
    : await response.text();
  return { status: response.status, body };
};

const profileOf = async (user: string) =>
  (await call(profileRoute.GET, jsonRequest("/api/profile", "GET", user))).body
    .profile as {
    handle: string;
    inviteCode: string;
  };

const addByCode = (user: string, code: string) =>
  call(friendsRoute.POST, jsonRequest("/api/friends", "POST", user, { code }));
const act = (user: string, other: string, action: string) =>
  call(
    friendRoute.POST,
    jsonRequest(`/api/friends/${other}`, "POST", user, { action }),
    { id: other },
  );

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
const sticker = (extra: Record<string, unknown> = {}) => ({
  name: "Wave",
  emojis: ["👋"],
  mimeType: "image/webp",
  width: 512,
  height: 512,
  image: webp(),
  ...extra,
});

const sharePack = async (
  user: string,
  options: Record<string, unknown> = {},
) => {
  const out = await call(
    packsRoute.POST,
    jsonRequest("/api/packs", "POST", user, { name: "Trip", ...options }),
  );
  expect(out.status).toBe(201);
  return out.body.pack as SharedPackDetail;
};
const addSticker = (
  user: string,
  packId: string,
  body: Record<string, unknown> = sticker(),
) =>
  call(
    stickersRoute.POST,
    jsonRequest(`/api/packs/${packId}/stickers`, "POST", user, body),
    { id: packId },
  );
const viewPack = (user: string | undefined, packId: string) =>
  call(packRoute.GET, jsonRequest(`/api/packs/${packId}`, "GET", user), {
    id: packId,
  });
const packsOf = async (user: string) =>
  (await call(packsRoute.GET, jsonRequest("/api/packs", "GET", user))).body
    .packs as SharedPackSummary[];

const challenge = async (
  user: string,
  scope: "friends" | "everyone" = "friends",
) => {
  const out = await call(
    challengesRoute.GET,
    jsonRequest(`/api/challenges?scope=${scope}`, "GET", user),
  );
  expect(out.status).toBe(200);
  return out.body as ChallengeState;
};
const enter = (user: string, extra: Record<string, unknown> = {}) =>
  call(
    entriesRoute.POST,
    jsonRequest("/api/challenges/entries", "POST", user, sticker(extra)),
  );
const vote = (user: string, id: string, method = "PUT") =>
  call(
    voteRoute[method as "PUT" | "DELETE"],
    jsonRequest(`/api/challenges/entries/${id}/vote`, method, user),
    { id },
  );
const reportIt = (user: string, kind: string, targetId: string) =>
  call(
    reportsRoute.POST,
    jsonRequest("/api/reports", "POST", user, {
      kind,
      targetId,
      reason: "Spam",
    }),
  );
const setProfile = (user: string, body: Record<string, unknown>) =>
  call(profileRoute.PUT, jsonRequest("/api/profile", "PUT", user, body));
const creator = (user: string | undefined, handle: string) =>
  call(creatorRoute.GET, jsonRequest(`/api/creators/${handle}`, "GET", user), {
    handle,
  });
const discover = async (user: string | undefined) =>
  (await call(discoverRoute.GET, jsonRequest("/api/discover", "GET", user)))
    .body.packs as SharedPackSummary[];
const save = (user: string, id: string) =>
  call(savesRoute.POST, jsonRequest(`/api/packs/${id}/saves`, "POST", user), {
    id,
  });
const patchPack = (user: string, id: string, body: Record<string, unknown>) =>
  call(packRoute.PATCH, jsonRequest(`/api/packs/${id}`, "PATCH", user, body), {
    id,
  });
const HOME = { latitude: 36.19, longitude: 44.01 };
const drop = (user: string, at = HOME) =>
  call(dropsRoute.POST, jsonRequest("/api/drops", "POST", user, sticker(at)));
const dropsOf = async (user: string) =>
  (await call(dropsRoute.GET, jsonRequest("/api/drops", "GET", user))).body
    .drops as { id: string; collected: boolean }[];
const collect = (
  user: string,
  id: string,
  at: { latitude: number; longitude: number },
) =>
  call(
    collectRoute.POST,
    jsonRequest(`/api/drops/${id}/collect`, "POST", user, at),
    { id },
  );

// --- weekly challenges ----------------------------------------------------------------------------------------

describe("weekly challenges", () => {
  it("needs a session", async () => {
    expect(
      (
        await call(
          challengesRoute.GET,
          jsonRequest("/api/challenges", "GET", undefined),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await call(
          entriesRoute.POST,
          jsonRequest("/api/challenges/entries", "POST", undefined, sticker()),
        )
      ).status,
    ).toBe(401);
  });

  it("gives everyone the same theme this week", async () => {
    const [a, b] = [await challenge("ana"), await challenge("ben")];
    expect(a.challenge).toEqual(b.challenge);
    expect(a.challenge.week).toBe(weekKey(new Date()));
    expect(a.entries).toEqual([]);
    expect(a.myEntry).toBeNull();
  });

  it("shows an entry to friends only by default, and to everyone when public", async () => {
    await befriend("ben", "ana");
    expect((await enter("ana")).status).toBe(201);
    expect((await challenge("ana")).myEntry?.visibility).toBe("friends");
    expect((await challenge("ben")).entries).toHaveLength(1);
    expect((await challenge("cat", "everyone")).entries).toHaveLength(0);

    await enter("ana", { visibility: "public" });
    expect((await challenge("cat", "everyone")).entries).toHaveLength(1);
    // The friends view stays about friends.
    expect((await challenge("cat", "friends")).entries).toHaveLength(0);
  });

  it("keeps one entry a person a week, replacing the last", async () => {
    await befriend("ben", "ana");
    notify.mockClear();
    const first = (await enter("ana")).body.entry;
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(["ben"], expect.objectContaining({ url: "/challenge" }));
    const second = (await enter("ana", { name: "Better" })).body.entry;
    expect(second.id).not.toBe(first.id);
    expect(notify).toHaveBeenCalledTimes(1); // replacing doesn't notify again
    const state = await challenge("ben");
    expect(state.entries.map((entry) => entry.name)).toEqual(["Better"]);
  });

  it("checks the picture", async () => {
    expect((await enter("ana", { image: "not base64!" })).status).toBe(400);
    expect((await enter("ana", { mimeType: "image/gif" })).status).toBe(400);
  });

  it("counts one vote a person, never your own, and takes votes back", async () => {
    await befriend("ben", "ana");
    await befriend("cat", "ana");
    const { id } = (await enter("ana")).body.entry;
    expect((await vote("ana", id)).status).toBe(400);
    expect((await vote("ben", id)).body).toEqual({ votes: 1, votedByMe: true });
    expect((await vote("ben", id)).body).toEqual({ votes: 1, votedByMe: true });
    expect((await vote("cat", id)).body.votes).toBe(2);
    expect((await challenge("ben")).entries[0]).toMatchObject({
      votes: 2,
      votedByMe: true,
    });
    expect((await vote("ben", id, "DELETE")).body).toEqual({
      votes: 1,
      votedByMe: false,
    });
    // Someone who can't see the entry can't vote on it.
    expect((await vote("dan", id)).status).toBe(404);
  });

  it("lets the author withdraw their entry", async () => {
    const { id } = (await enter("ana")).body.entry;
    expect(
      (
        await call(entryRoute.DELETE, jsonRequest(`/x`, "DELETE", "ben"), {
          id,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await call(entryRoute.DELETE, jsonRequest(`/x`, "DELETE", "ana"), {
          id,
        })
      ).status,
    ).toBe(200);
    expect((await challenge("ana")).myEntry).toBeNull();
  });

  it("serves the picture only to people who can see the entry", async () => {
    await befriend("ben", "ana");
    const { id } = (await enter("ana")).body.entry;
    const image = await entryImageRoute.GET(jsonRequest("/x", "GET", "ben"), {
      id,
    });
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/webp");
    expect(
      (await entryImageRoute.GET(jsonRequest("/x", "GET", "cat"), { id }))
        .status,
    ).toBe(404);
  });

  it("names last week's winner and counts wins, and closes voting after the week", async () => {
    await befriend("ben", "ana");
    await befriend("cat", "ana");
    const last = previousWeek(weekKey(new Date()));
    const values = (
      id: string,
      author: string,
      votes: number,
      minutes: number,
    ) =>
      `('${id}', '${last}', '${author}', 'Old', 'image/webp', 1, 1, '\\x00', 'friends', false, ${votes}, now() - interval '${minutes} minutes')`;
    await content.client.exec(
      `INSERT INTO "challengeEntry" (id, week, "authorId", name, "mimeType", width, height, image, visibility, hidden, "voteCount", "createdAt") VALUES ${[
        values("e-ana", "ana", 3, 10),
        values("e-ben", "ben", 3, 20),
        values("e-cat", "cat", 1, 30),
      ].join(", ")}`,
    );
    // A tie goes to the earlier entry.
    expect((await challenge("ana")).lastWinner?.entry.id).toBe("e-ben");
    expect((await challenge("ben")).wins).toBe(1);
    expect((await challenge("ana")).wins).toBe(0);
    expect((await vote("ana", "e-cat")).status).toBe(409);
  });

  it("hides an entry after reports from several people", async () => {
    const reporters = ["ben", "cat", "dan"].slice(0, HIDE_AFTER_REPORTS);
    const { id } = (await enter("ana", { visibility: "public" })).body.entry;
    for (const [index, user] of reporters.entries()) {
      expect((await reportIt(user, "entry", id)).status).toBe(201);
      const visible = (await challenge("eve", "everyone")).entries.length;
      expect(visible).toBe(index < reporters.length - 1 ? 1 : 0);
    }
    // The author still sees it, marked hidden.
    expect((await challenge("ana")).myEntry?.hidden).toBe(true);
  });

  it("doesn't count the same reporter twice", async () => {
    const { id } = (await enter("ana", { visibility: "public" })).body.entry;
    for (let i = 0; i < HIDE_AFTER_REPORTS; i++)
      await reportIt("ben", "entry", id);
    expect((await challenge("eve", "everyone")).entries).toHaveLength(1);
  });

  it("hides entries across a block", async () => {
    await enter("ana", { visibility: "public" });
    const { inviteCode } = await profileOf("ana");
    expect(inviteCode).toBeTruthy();
    await act("cat", "ana", "block");
    expect((await challenge("cat", "everyone")).entries).toHaveLength(0);
  });
});

// --- creator pages and Discover --------------------------------------------------------------------------------

describe("creator pages", () => {
  it("are private until the creator opts in", async () => {
    const me = (
      await call(profileRoute.GET, jsonRequest("/api/profile", "GET", "ana"))
    ).body.profile;
    expect(me).toMatchObject({ isPublic: false, bio: "", invitesJoined: 0 });
    expect((await creator("ben", "ana")).status).toBe(404);
    expect((await creator(undefined, "ana")).status).toBe(404);
    expect((await creator("ana", "ana")).body.creator.isMe).toBe(true);
  });

  it("show friends a private page", async () => {
    await befriend("ben", "ana");
    expect((await creator("ben", "ana")).status).toBe(200);
  });

  it("show a public page to anyone, with only the packs they may open", async () => {
    expect(
      (await setProfile("ana", { isPublic: true, bio: " Stickers daily " }))
        .body.profile,
    ).toMatchObject({
      isPublic: true,
      bio: "Stickers daily",
    });
    await sharePack("ana", { name: "Secret" });
    await sharePack("ana", { name: "Open", visibility: "public" });
    const page = await creator(undefined, "@Ana");
    expect(page.status).toBe(200);
    expect(page.body.creator).toMatchObject({
      bio: "Stickers daily",
      person: { handle: "ana" },
    });
    expect(page.body.packs.map((pack: SharedPackSummary) => pack.name)).toEqual(
      ["Open"],
    );

    await befriend("ben", "ana");
    expect((await creator("ben", "ana")).body.packs).toHaveLength(2);
    await act("cat", "ana", "block");
    expect((await creator("cat", "ana")).status).toBe(404);
  });

  it("check the bio", async () => {
    expect((await setProfile("ana", { bio: "x".repeat(161) })).status).toBe(
      400,
    );
    expect((await setProfile("ana", { handle: "bad handle" })).status).toBe(
      400,
    );
    expect((await setProfile("ana", {})).status).toBe(200);
  });

  it("have a web page that only shows public profiles", async () => {
    const hidden = await creatorLink.GET(request("/c/ana"), { handle: "ana" });
    expect(await hidden.text()).not.toContain("Ana");
    await setProfile("ana", { isPublic: true, bio: "<b>hi</b>" });
    const pack = await sharePack("ana", { visibility: "public" });
    await addSticker("ana", pack.id);
    const html = await (
      await creatorLink.GET(request("/c/ana"), { handle: "ana" })
    ).text();
    expect(html).toContain("Ana (@ana)");
    expect(html).toContain("&#60;b&#62;hi");
    expect(html).toContain(`/api/packs/${pack.id}/stickers/`);
    expect(
      (await creatorLink.GET(request("/c/nobody"), { handle: "nobody" }))
        .status,
    ).toBe(404);
  });
});

describe("discover", () => {
  const listedPack = async (user: string, name: string) => {
    const pack = await sharePack(user, { name, visibility: "public" });
    expect(
      (await patchPack(user, pack.id, { listed: true })).body.pack.listed,
    ).toBe(true);
    return pack;
  };

  it("lists only listed public packs of public creators, the most saved first", async () => {
    await setProfile("ana", { isPublic: true });
    await setProfile("ben", { isPublic: true });
    const a = await listedPack("ana", "Ana's");
    const b = await listedPack("ben", "Ben's");
    await listedPack("cat", "Private creator"); // cat's profile isn't public
    await sharePack("ana", { name: "Not listed", visibility: "public" });

    expect((await save("cat", b.id)).body).toEqual({ saveCount: 1 });
    expect((await save("cat", b.id)).body).toEqual({ saveCount: 1 });
    expect((await save("ben", b.id)).body).toEqual({ saveCount: 1 }); // owners don't count
    expect((await discover(undefined)).map((pack) => pack.id)).toEqual([
      b.id,
      a.id,
    ]);

    await act("dan", "ben", "block");
    expect((await discover("dan")).map((pack) => pack.id)).toEqual([a.id]);
  });

  it("drops a pack that goes back to friends only", async () => {
    await setProfile("ana", { isPublic: true });
    const pack = await listedPack("ana", "Mine");
    const patched = await patchPack("ana", pack.id, { visibility: "friends" });
    expect(patched.body.pack).toMatchObject({
      visibility: "friends",
      listed: false,
    });
    expect(await discover(undefined)).toEqual([]);
  });

  it("hides a reported pack from everyone but its owner", async () => {
    await setProfile("ana", { isPublic: true });
    const pack = await listedPack("ana", "Reported");
    for (const user of ["ben", "cat", "dan"].slice(0, HIDE_AFTER_REPORTS))
      await reportIt(user, "pack", pack.id);
    expect(await discover(undefined)).toEqual([]);
    expect((await viewPack("eve", pack.id)).status).toBe(404);
    expect((await viewPack("ana", pack.id)).body.pack.hidden).toBe(true);
    expect((await packsOf("ana")).map((item) => item.id)).toEqual([pack.id]);
  });
});

// --- invite rewards -----------------------------------------------------------------------------------------------

describe("invite rewards", () => {
  const joined = async (user: string) =>
    (await call(profileRoute.GET, jsonRequest("/api/profile", "GET", user)))
      .body.profile.invitesJoined as number;

  it("count new accounts that join with an invite, once each", async () => {
    await befriend("ben", "ana");
    expect(await joined("ana")).toBe(1);
    expect(notify).toHaveBeenCalledWith(
      ["ana"],
      expect.objectContaining({ title: "Invite reward unlocked" }),
    );
    // Ben joining someone else afterwards doesn't move the credit.
    await befriend("ben", "cat");
    expect(await joined("cat")).toBe(0);
    expect(await joined("ana")).toBe(1);
    await befriend("cat", "ana");
    await befriend("dan", "ana");
    expect(await joined("ana")).toBe(3);
  });

  it("don't count accounts made long ago", async () => {
    await befriend("oldfred", "ana");
    expect(await joined("ana")).toBe(0);
  });
});

// --- sticker drops ----------------------------------------------------------------------------------------------

describe("sticker drops", () => {
  it("are seen by friends only, and collected by being there", async () => {
    await befriend("ben", "ana");
    const out = await drop("ana");
    expect(out.status).toBe(201);
    const id = out.body.drop.id as string;
    expect(notify).toHaveBeenLastCalledWith(
      ["ben"],
      expect.objectContaining({ url: "/map" }),
    );

    expect(await dropsOf("ben")).toEqual([
      expect.objectContaining({ id, collected: false }),
    ]);
    expect(await dropsOf("cat")).toEqual([]);
    expect((await collect("cat", id, HOME)).status).toBe(404);

    // The picture stays closed until collected.
    expect(
      (await dropImageRoute.GET(jsonRequest("/x", "GET", "ben"), { id }))
        .status,
    ).toBe(404);
    const far = await collect("ben", id, {
      latitude: HOME.latitude + 0.01,
      longitude: HOME.longitude,
    });
    expect(far.status).toBe(403);
    expect(far.body.error).toBe("TOO_FAR");
    const near = await collect("ben", id, {
      latitude: HOME.latitude + 0.0005,
      longitude: HOME.longitude,
    });
    expect(near.status).toBe(200);
    expect(near.body.drop.collected).toBe(true);
    expect(
      (await dropImageRoute.GET(jsonRequest("/x", "GET", "ben"), { id }))
        .status,
    ).toBe(200);
    expect((await collect("ana", id, HOME)).status).toBe(400);
  });

  it("check the location and the limit", async () => {
    expect((await drop("ana", { latitude: 91, longitude: 0 })).status).toBe(
      400,
    );
    for (let i = 0; i < MAX_ACTIVE_DROPS; i++)
      expect((await drop("ana")).status).toBe(201);
    expect((await drop("ana")).status).toBe(409);
  });

  it("disappear when expired or picked back up", async () => {
    await befriend("ben", "ana");
    const id = (await drop("ana")).body.drop.id as string;
    expect(
      (await call(dropRoute.DELETE, jsonRequest("/x", "DELETE", "ben"), { id }))
        .status,
    ).toBe(404);
    expect(
      (await call(dropRoute.DELETE, jsonRequest("/x", "DELETE", "ana"), { id }))
        .status,
    ).toBe(200);
    expect(await dropsOf("ben")).toEqual([]);

    const old = (await drop("ana")).body.drop.id as string;
    await content.client.exec(
      `UPDATE "stickerDrop" SET "expiresAt" = now() - interval '1 minute' WHERE id = '${old}'`,
    );
    expect(await dropsOf("ben")).toEqual([]);
    expect((await collect("ben", old, HOME)).status).toBe(404);
  });
});
