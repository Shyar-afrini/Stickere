/**
 * Day streaks for the Inspiration tab and the "On Fire" trophy: how many days in a row someone made a sticker.
 * Pure functions on local calendar days ("2026-12-19"), so they are easy to test and follow the phone's time zone.
 */

const pad = (value: number) => String(value).padStart(2, "0");

/** The local calendar day of a moment, as `YYYY-MM-DD`. */
export const dayKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** The day `offset` days after `date` (negative goes back), at local noon so daylight saving never skips a day. */
export function addDays(date: Date, offset: number) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12);
  return next;
}

export type Streak = {
  /** Days in a row up to today, or up to yesterday while today is still open. */
  current: number;
  /** The longest run ever. */
  best: number;
  /** Whether today already counts. */
  doneToday: boolean;
};

/** Streaks from the days something was made on. */
export function streakFrom(days: Iterable<string>, today: Date): Streak {
  const set = new Set(days);
  const doneToday = set.has(dayKey(today));

  // Today not done yet doesn't break the streak: it runs until midnight.
  let current = 0;
  for (let cursor = doneToday ? today : addDays(today, -1); set.has(dayKey(cursor)); cursor = addDays(cursor, -1)) {
    current++;
  }

  let best = 0;
  for (const day of set) {
    const [year, month, date] = day.split("-").map(Number);
    const start = new Date(year, month - 1, date, 12);
    // Only count runs from their first day.
    if (set.has(dayKey(addDays(start, -1)))) continue;
    let length = 0;
    for (let cursor = start; set.has(dayKey(cursor)); cursor = addDays(cursor, 1)) length++;
    best = Math.max(best, length);
  }
  return { current, best: Math.max(best, current), doneToday };
}

/** The last `count` days, oldest first, each with whether something was made that day. */
export function recentDays(days: Iterable<string>, today: Date, count = 7) {
  const set = new Set(days);
  return Array.from({ length: count }, (_, index) => {
    const date = addDays(today, index - count + 1);
    return { day: dayKey(date), date, done: set.has(dayKey(date)) };
  });
}
