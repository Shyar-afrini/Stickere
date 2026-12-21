import { addDays, dayKey, recentDays, streakFrom } from "@/lib/streak";

const today = new Date(2026, 11, 19, 15, 30); // 19 Dec 2026, 3:30 PM local
const ago = (days: number) => dayKey(addDays(today, -days));

describe("dayKey", () => {
  it("uses the local calendar day", () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(dayKey(new Date(2026, 0, 6, 0, 1))).toBe("2026-01-06");
  });
});

describe("addDays", () => {
  it("crosses months and years", () => {
    expect(dayKey(addDays(new Date(2026, 11, 31), 1))).toBe("2027-01-01");
    expect(dayKey(addDays(new Date(2026, 2, 1), -1))).toBe("2026-02-28");
  });
});

describe("streakFrom", () => {
  it("is zero with nothing made", () => {
    expect(streakFrom([], today)).toEqual({ current: 0, best: 0, doneToday: false });
  });

  it("counts days in a row up to today", () => {
    expect(streakFrom([ago(0), ago(1), ago(2)], today)).toEqual({ current: 3, best: 3, doneToday: true });
  });

  it("keeps yesterday's streak alive until today ends", () => {
    expect(streakFrom([ago(1), ago(2)], today)).toMatchObject({ current: 2, doneToday: false });
  });

  it("breaks after a missed day", () => {
    expect(streakFrom([ago(2), ago(3), ago(4)], today)).toMatchObject({ current: 0, best: 3 });
  });

  it("counts a day once however many stickers were made", () => {
    expect(streakFrom([ago(0), ago(0), ago(0)], today).current).toBe(1);
  });

  it("remembers the longest run", () => {
    const days = [ago(0), ago(1), ...[10, 11, 12, 13, 14, 15, 16].map(ago)];
    expect(streakFrom(days, today)).toMatchObject({ current: 2, best: 7 });
  });

  it("runs across a month and a year end", () => {
    const newYear = new Date(2027, 0, 2, 9);
    const days = ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"];
    expect(streakFrom(days, newYear)).toMatchObject({ current: 4, best: 4 });
  });
});

describe("recentDays", () => {
  it("lists the last 7 days oldest first, ending today", () => {
    const week = recentDays([ago(0), ago(3)], today);
    expect(week).toHaveLength(7);
    expect(week[6]).toMatchObject({ day: "2026-12-19", done: true });
    expect(week[0].day).toBe("2026-12-13");
    expect(week.filter((day) => day.done).map((day) => day.day)).toEqual([ago(3), ago(0)]);
  });
});
