import {
  CHALLENGE_THEMES,
  daysUntil,
  isLatitude,
  isLongitude,
  isWeekKey,
  nextReward,
  previousWeek,
  themeFor,
  unlockedFrames,
  weekEnd,
  weekKey,
  weekStart,
} from "@/lib/social/growth";

describe("weekKey", () => {
  it("follows ISO weeks, Monday to Sunday in UTC", () => {
    expect(weekKey(new Date("2026-12-21T00:00:00Z"))).toBe("2026-W52"); // Monday
    expect(weekKey(new Date("2026-12-27T23:59:59Z"))).toBe("2026-W52"); // Sunday
    expect(weekKey(new Date("2026-12-28T00:00:00Z"))).toBe("2026-W53");
  });

  it("puts days around New Year in the week their Thursday decides", () => {
    expect(weekKey(new Date("2027-01-01T12:00:00Z"))).toBe("2026-W53");
    expect(weekKey(new Date("2027-01-04T12:00:00Z"))).toBe("2027-W01");
    expect(weekKey(new Date("2024-12-30T12:00:00Z"))).toBe("2025-W01");
  });

  it("round-trips through weekStart and steps back across years", () => {
    for (const key of ["2025-W01", "2026-W52", "2026-W53", "2027-W10"]) {
      expect(weekKey(weekStart(key))).toBe(key);
      expect(weekEnd(key).getTime() - weekStart(key).getTime()).toBe(7 * 24 * 60 * 60 * 1000);
    }
    expect(weekStart("2026-W52").toISOString()).toBe("2026-12-21T00:00:00.000Z");
    expect(previousWeek("2027-W01")).toBe("2026-W53");
    expect(previousWeek("2026-W52")).toBe("2026-W51");
  });

  it("checks the format", () => {
    expect(isWeekKey("2026-W51")).toBe(true);
    expect(isWeekKey("2026-51")).toBe(false);
    expect(() => weekStart("nope")).toThrow();
  });
});

describe("themeFor", () => {
  it("is the same all week and moves on each week", () => {
    expect(themeFor("2026-W51")).toBe(themeFor("2026-W51"));
    expect(themeFor("2026-W51")).not.toBe(themeFor("2026-W52"));
    expect(themeFor("2026-W53")).not.toBe(themeFor("2027-W01"));
  });

  it("goes through every theme before repeating", () => {
    const seen = new Set<string>();
    let week = "2026-W40";
    for (let i = 0; i < CHALLENGE_THEMES.length; i++) {
      seen.add(themeFor(week).title);
      week = weekKey(new Date(weekStart(week).getTime() + 7 * 24 * 60 * 60 * 1000));
    }
    expect(seen.size).toBe(CHALLENGE_THEMES.length);
  });
});

describe("daysUntil", () => {
  it("counts today and never goes below one", () => {
    const end = new Date("2026-12-28T00:00:00Z");
    expect(daysUntil(end, new Date("2026-12-21T00:00:00Z").getTime())).toBe(7);
    expect(daysUntil(end, new Date("2026-12-27T20:00:00Z").getTime())).toBe(1);
    expect(daysUntil(end, new Date("2026-12-29T00:00:00Z").getTime())).toBe(1);
  });
});

describe("invite rewards", () => {
  it("unlock the heart at one join and the star at three", () => {
    expect(unlockedFrames(0)).toEqual([]);
    expect(unlockedFrames(1)).toEqual(["heart"]);
    expect(unlockedFrames(5)).toEqual(["heart", "star"]);
  });

  it("say what comes next", () => {
    expect(nextReward(0)).toMatchObject({ frame: "heart", remaining: 1 });
    expect(nextReward(1)).toMatchObject({ frame: "star", remaining: 2 });
    expect(nextReward(3)).toBeNull();
  });
});

describe("coordinates", () => {
  it("accept only real latitudes and longitudes", () => {
    expect(isLatitude(36.19)).toBe(true);
    expect(isLatitude(-91)).toBe(false);
    expect(isLatitude("36")).toBe(false);
    expect(isLatitude(Number.NaN)).toBe(false);
    expect(isLongitude(180)).toBe(true);
    expect(isLongitude(181)).toBe(false);
  });
});
