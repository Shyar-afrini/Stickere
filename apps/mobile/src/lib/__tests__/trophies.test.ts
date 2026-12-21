import { TROPHIES, trophyProgress, type TrophyStats } from "@/lib/trophies";

const none: TrophyStats = {
  stickers: 0,
  packs: 0,
  places: 0,
  stories: 0,
  animated: 0,
  sounds: 0,
  exports: 0,
  sharedPacks: 0,
  remixes: 0,
  nightOwl: false,
  bestStreak: 0,
  challengeWins: 0,
  invitesJoined: 0,
};

const byId = (stats: Partial<TrophyStats>) =>
  Object.fromEntries(trophyProgress({ ...none, ...stats }).map((trophy) => [trophy.id, trophy]));

describe("trophyProgress", () => {
  it("earns nothing on a new phone, and says how to start", () => {
    const all = trophyProgress(none);
    expect(all.every((trophy) => !trophy.earned)).toBe(true);
    expect(byId({}).collector.caption).toBe("Make 10 stickers");
  });

  it("shows progress toward a goal", () => {
    expect(byId({ stickers: 3 }).collector).toMatchObject({ earned: false, caption: "3 of 10" });
    expect(byId({ stickers: 3 }).first).toMatchObject({ earned: true, caption: "Earned" });
  });

  it("earns at exactly the goal", () => {
    expect(byId({ stickers: 10 }).collector.earned).toBe(true);
    expect(byId({ bestStreak: 6 }).streak).toMatchObject({ earned: false, caption: "6 of 7" });
    expect(byId({ bestStreak: 7 }).streak.earned).toBe(true);
  });

  it("counts the friends trophies", () => {
    expect(byId({ sharedPacks: 1 }).friends.earned).toBe(true);
    expect(byId({ remixes: 2 }).remixer.earned).toBe(true);
    expect(byId({ sounds: 1 }).voice.earned).toBe(true);
    expect(byId({ nightOwl: true }).owl.earned).toBe(true);
  });

  it("keeps a one-step trophy's hint instead of showing 0 of 1", () => {
    expect(byId({}).animator.caption).toBe("Make a GIF sticker");
  });

  it("has unique ids", () => {
    expect(new Set(TROPHIES.map((trophy) => trophy.id)).size).toBe(TROPHIES.length);
  });

  it("counts challenge wins and friends who joined", () => {
    expect(byId({ challengeWins: 1 }).winner.earned).toBe(true);
    expect(byId({ invitesJoined: 2 }).ambassador.earned).toBe(false);
    expect(byId({ invitesJoined: 3 }).ambassador.earned).toBe(true);
  });
});
