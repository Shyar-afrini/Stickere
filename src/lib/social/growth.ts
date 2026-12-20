/**
 * Rules for the growth features (weekly challenges, creator pages and Discover, invite rewards, sticker drops) that
 * the app and the server both use. Pure functions, no React Native or Node imports.
 */
import type { Person, Visibility } from "./rules";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The ISO week a moment falls in, as "2026-W51" (weeks start on Monday, in UTC so everyone shares one week). */
export function weekKey(date: Date) {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = day.getUTCDay() || 7;
  // The Thursday of this week decides the year the week belongs to.
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(day.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((day.getTime() - yearStart) / DAY_MS + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** Monday 00:00 UTC of a week key. */
export function weekStart(key: string) {
  const match = /^(\d{4})-W(\d{2})$/.exec(key);
  if (!match) throw new Error(`Not a week: ${key}`);
  const year = Number(match[1]);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const monday = jan4.getTime() - ((jan4.getUTCDay() || 7) - 1) * DAY_MS;
  return new Date(monday + (Number(match[2]) - 1) * 7 * DAY_MS);
}

/** Whole days until a moment, counting today: "1" on the last day. */
export const daysUntil = (end: Date, now: number) => Math.max(1, Math.ceil((end.getTime() - now) / DAY_MS));

export const weekEnd = (key: string) => new Date(weekStart(key).getTime() + 7 * DAY_MS);
export const previousWeek = (key: string) => weekKey(new Date(weekStart(key).getTime() - DAY_MS));
export const isWeekKey = (key: string) => /^\d{4}-W\d{2}$/.test(key);

/** One theme a week, the same for everyone. Ordered so neighbouring weeks feel different. */
export const CHALLENGE_THEMES = [
  { title: "Monday Mood", hint: "The face you make when the alarm rings." },
  { title: "Pet Royalty", hint: "Crown a pet, any pet." },
  { title: "Food Fight", hint: "Your favourite snack, with attitude." },
  { title: "Tiny Victories", hint: "Celebrate something small." },
  { title: "Retro Rewind", hint: "Make it look like it came from the 90s." },
  { title: "Inside Joke", hint: "Only your friends will get it." },
  { title: "Plot Twist", hint: "Something that is not what it seems." },
  { title: "Weather Report", hint: "How the sky feels today." },
  { title: "Big Reaction", hint: "The perfect reply in one sticker." },
  { title: "Hometown", hint: "A place, a dish or a word from home." },
  { title: "Sleepy Squad", hint: "Peak tiredness, sticker form." },
  { title: "Glow Up", hint: "Before and after, in one picture." },
  { title: "Say It With Sound", hint: "A voice sticker that says it best." },
  { title: "Opposite Day", hint: "Flip something upside down." },
  { title: "Tiny World", hint: "Make something huge look small." },
  { title: "Party Mode", hint: "Ready for the weekend." },
  { title: "Brain Freeze", hint: "When your mind goes blank." },
  { title: "Comfort Zone", hint: "Your cosiest thing." },
  { title: "Main Character", hint: "You, starring in your own movie." },
  { title: "Art Attack", hint: "Draw on a photo and make it yours." },
  { title: "Nope", hint: "The most polite way to say no." },
  { title: "Road Trip", hint: "Somewhere you went, or want to go." },
  { title: "Self Portrait", hint: "You, in one sticker." },
  { title: "Thank You", hint: "Something to send to someone kind." },
  { title: "Chaos Energy", hint: "Pure, harmless chaos." },
  { title: "Season Mood", hint: "What this time of year feels like." },
] as const;

export type ChallengeTheme = (typeof CHALLENGE_THEMES)[number];

export function themeFor(key: string): ChallengeTheme {
  // Weeks since the first Monday of 2024, so every week moves to the next theme, across years too.
  const weeks = Math.round((weekStart(key).getTime() - weekStart("2024-W01").getTime()) / (7 * DAY_MS));
  const index = ((weeks % CHALLENGE_THEMES.length) + CHALLENGE_THEMES.length) % CHALLENGE_THEMES.length;
  return CHALLENGE_THEMES[index];
}

/** Reports from this many different people hide a pack or a challenge entry until someone reviews it. */
export const HIDE_AFTER_REPORTS = 3;
export const MAX_BIO = 160;
export const DISCOVER_PAGE = 50;

/** Invite rewards: sticker frames unlocked by friends who joined with your invite. */
export const INVITE_REWARDS = [
  { frame: "heart", joins: 1, label: "Heart Frame" },
  { frame: "star", joins: 3, label: "Star Frame" },
] as const;
export type RewardFrame = (typeof INVITE_REWARDS)[number]["frame"];
/** Only accounts this new count as joining through an invite. */
export const INVITE_WINDOW_DAYS = 7;

export const unlockedFrames = (joins: number): RewardFrame[] =>
  INVITE_REWARDS.filter((reward) => joins >= reward.joins).map((reward) => reward.frame);

/** The next reward and how many more joins it needs, or null when everything is unlocked. */
export function nextReward(joins: number) {
  const next = INVITE_REWARDS.find((reward) => joins < reward.joins);
  return next ? { ...next, remaining: next.joins - joins } : null;
}

/** Sticker drops: left at a place for friends, collected by being there. */
export const DROP_COLLECT_RADIUS_M = 150;
export const DROP_LIFETIME_DAYS = 30;
export const MAX_ACTIVE_DROPS = 20;

export const isLatitude = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= -90 && value <= 90;
export const isLongitude = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= -180 && value <= 180;

export type ChallengeScope = "friends" | "everyone";

export type ChallengeEntryInfo = {
  id: string;
  week: string;
  name: string;
  width: number;
  height: number;
  visibility: Visibility;
  author: Person;
  isMine: boolean;
  votes: number;
  votedByMe: boolean;
  hidden: boolean;
  createdAt: string;
};

export type ChallengeInfo = {
  week: string;
  title: string;
  hint: string;
  endsAt: string;
};

export type ChallengeState = {
  challenge: ChallengeInfo;
  entries: ChallengeEntryInfo[];
  myEntry: ChallengeEntryInfo | null;
  lastWinner: { challenge: ChallengeInfo; entry: ChallengeEntryInfo } | null;
  /** Past weeks the viewer's entry had the most votes among friends. */
  wins: number;
};

export type CreatorPage = {
  person: Person;
  bio: string;
  isPublic: boolean;
  isMe: boolean;
};

export type DropInfo = {
  id: string;
  name: string;
  author: Person;
  isMine: boolean;
  latitude: number;
  longitude: number;
  collected: boolean;
  mimeType: string;
  width: number;
  height: number;
  expiresAt: string;
};

export const entryImagePath = (entryId: string) => `/api/challenges/entries/${entryId}/image`;
export const dropImagePath = (dropId: string) => `/api/drops/${dropId}/image`;
export const creatorLinkPath = (handle: string) => `/c/${handle}`;
