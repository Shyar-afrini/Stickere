import { useLiveQuery } from "drizzle-orm/expo-sqlite";
import { useMemo } from "react";

import { db } from "@/db";
import { packs, stickers } from "@/db/schema";
import { promptFor } from "@/lib/daily-prompt";
import { getChallengeWins, getExportCount, getInvitesJoined } from "@/lib/settings";
import { dayKey, recentDays, streakFrom } from "@/lib/streak";
import { trophyProgress, type TrophyStats } from "@/lib/trophies";

/**
 * Everything the Inspiration and Trophies tabs count, from the library on this phone. Live: making a sticker
 * updates the streak and the trophies at once.
 */
export function useActivity(now = new Date()) {
  const stickerRows = useLiveQuery(
    db
      .select({
        createdAt: stickers.createdAt,
        story: stickers.story,
        placeName: stickers.placeName,
        locality: stickers.locality,
        isAnimated: stickers.isAnimated,
        soundPath: stickers.soundPath,
        creditHandle: stickers.creditHandle,
      })
      .from(stickers),
  );
  const packRows = useLiveQuery(db.select({ id: packs.id, sharedId: packs.sharedId }).from(packs));
  const today = dayKey(now);

  return useMemo(() => {
    const rows = stickerRows.data;
    const days = rows.map((row) => dayKey(row.createdAt));
    // Midday of the day the hook was rendered for, so the streak doesn't change under the reader.
    const [year, month, date] = today.split("-").map(Number);
    const noon = new Date(year, month - 1, date, 12);
    const streak = streakFrom(days, noon);
    const places = new Set(
      rows.map((row) => row.placeName || row.locality).filter((place): place is string => Boolean(place)),
    );
    const stats: TrophyStats = {
      stickers: rows.length,
      packs: packRows.data.length,
      places: places.size,
      stories: rows.filter((row) => row.story).length,
      animated: rows.filter((row) => row.isAnimated).length,
      sounds: rows.filter((row) => row.soundPath).length,
      exports: getExportCount(),
      challengeWins: getChallengeWins(),
      invitesJoined: getInvitesJoined(),
      sharedPacks: packRows.data.filter((row) => row.sharedId).length,
      remixes: rows.filter((row) => row.creditHandle).length,
      nightOwl: rows.some((row) => row.createdAt.getHours() < 5),
      bestStreak: streak.best,
    };
    return {
      isLoading: stickerRows.updatedAt === undefined || packRows.updatedAt === undefined,
      streak,
      week: recentDays(days, noon, 7),
      prompt: promptFor(noon),
      trophies: trophyProgress(stats),
    };
  }, [stickerRows.data, stickerRows.updatedAt, packRows.data, packRows.updatedAt, today]);
}
