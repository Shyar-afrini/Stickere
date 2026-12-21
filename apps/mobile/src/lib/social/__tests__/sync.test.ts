import type { SharedPackDetail, SharedStickerInfo } from "@stickere/shared/social/rules";
import { planSync } from "@/lib/social/sync";

const me = { id: "me", name: "Me", handle: "me" };
const friend = { id: "friend", name: "Friend", handle: "friend" };

const onServer = (id: string, author = me): SharedStickerInfo => ({
  id,
  name: id,
  emojis: [],
  mimeType: "image/webp",
  width: 512,
  height: 512,
  soundDurationMs: null,
  author,
  remixOf: null,
  position: 0,
  createdAt: "2026-12-19T00:00:00Z",
});

const pack = (stickers: SharedStickerInfo[]): SharedPackDetail => ({
  id: "pack",
  name: "Trip",
  visibility: "friends",
  friendsCanAdd: true,
  listed: false,
  hidden: false,
  saveCount: 0,
  owner: me,
  isMine: true,
  stickerCount: stickers.length,
  coverStickerId: stickers[0]?.id ?? null,
  updatedAt: "2026-12-19T00:00:00Z",
  canAdd: true,
  stickers,
});

const local = (id: number, sharedId: string | null) => ({ id, sharedId });

describe("planSync", () => {
  it("uploads everything the first time", () => {
    const plan = planSync([local(1, null), local(2, null)], pack([]));
    expect(plan.upload.map((s) => s.id)).toEqual([1, 2]);
    expect(plan.remove).toEqual([]);
  });

  it("does nothing when the shared copy is up to date", () => {
    expect(planSync([local(1, "a"), local(2, "b")], pack([onServer("a"), onServer("b")]))).toEqual({
      upload: [],
      remove: [],
    });
  });

  it("uploads new stickers and removes deleted ones", () => {
    const plan = planSync([local(1, "a"), local(3, null)], pack([onServer("a"), onServer("b")]));
    expect(plan.upload.map((s) => s.id)).toEqual([3]);
    expect(plan.remove.map((s) => s.id)).toEqual(["b"]);
  });

  it("re-uploads a sticker whose shared copy disappeared", () => {
    const plan = planSync([local(1, "gone")], pack([]));
    expect(plan.upload.map((s) => s.id)).toEqual([1]);
  });

  it("never removes what friends added", () => {
    const plan = planSync([local(1, "a")], pack([onServer("a"), onServer("f", friend)]));
    expect(plan.remove).toEqual([]);
  });
});
