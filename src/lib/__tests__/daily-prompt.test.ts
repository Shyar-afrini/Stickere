import { PROMPTS, promptFor, upcomingPrompts } from "@/lib/daily-prompt";
import { addDays } from "@/lib/streak";

const start = new Date(2026, 11, 19, 8);

describe("promptFor", () => {
  it("is the same all day long", () => {
    expect(promptFor(new Date(2026, 11, 19, 0, 1))).toBe(promptFor(new Date(2026, 11, 19, 23, 59)));
  });

  it("changes every day", () => {
    for (let day = 0; day < 60; day++) {
      expect(promptFor(addDays(start, day))).not.toBe(promptFor(addDays(start, day + 1)));
    }
  });

  it("uses every prompt once before repeating", () => {
    const cycle = Array.from({ length: PROMPTS.length }, (_, day) => promptFor(addDays(start, day)));
    expect(new Set(cycle).size).toBe(PROMPTS.length);
    expect(promptFor(addDays(start, PROMPTS.length))).toBe(cycle[0]);
  });

  it("works for days before the list's start date", () => {
    expect(PROMPTS).toContain(promptFor(new Date(2025, 5, 1)));
  });

  it("has a title, an idea and an emoji for every prompt", () => {
    for (const prompt of PROMPTS) {
      expect(prompt.title.length).toBeGreaterThan(0);
      expect(prompt.idea.length).toBeGreaterThan(0);
      expect(prompt.emoji.length).toBeGreaterThan(0);
    }
  });
});

describe("upcomingPrompts", () => {
  it("previews the next days, starting tomorrow", () => {
    const next = upcomingPrompts(start, 3);
    expect(next.map((entry) => entry.day)).toEqual(["2026-12-20", "2026-12-21", "2026-12-22"]);
    expect(next[0].prompt).toBe(promptFor(addDays(start, 1)));
  });
});
