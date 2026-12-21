import type { Sticker } from "@/db/schema";
import { getAuthUrl } from "@/lib/auth/config";

import { call, readBase64 } from "./client";
import {
  creatorLinkPath,
  type ChallengeEntryInfo,
  type ChallengeScope,
  type ChallengeState,
  type CreatorPage,
  type DropInfo,
} from "@stickere/shared/social/growth";
import type { SharedPackSummary, Visibility } from "@stickere/shared/social/rules";

/** The app's side of `/api/challenges`, `/api/creators`, `/api/discover` and `/api/drops`. */

const id = (value: string) => encodeURIComponent(value);

/** The image part of an upload, from a sticker on this phone. */
const imageOf = async (sticker: Sticker) => ({
  name: sticker.name,
  mimeType: sticker.mimeType,
  width: sticker.width,
  height: sticker.height,
  image: await readBase64(sticker.path),
});

// --- weekly challenges ----------------------------------------------------------------------------------------

export const getChallenge = (scope: ChallengeScope) => call<ChallengeState>(`/api/challenges?scope=${scope}`);

/** Enters (or replaces the user's entry, `replaced`) in this week's challenge. */
export const enterChallenge = async (sticker: Sticker, visibility: Visibility) =>
  call<{ entry: ChallengeEntryInfo; replaced: boolean }>("/api/challenges/entries", {
    method: "POST",
    body: { ...(await imageOf(sticker)), visibility },
  });

export const withdrawEntry = (entryId: string) => call(`/api/challenges/entries/${id(entryId)}`, { method: "DELETE" });

export const setVote = (entryId: string, voted: boolean) =>
  call<{ votes: number; votedByMe: boolean }>(`/api/challenges/entries/${id(entryId)}/vote`, {
    method: voted ? "PUT" : "DELETE",
  });

// --- creators and Discover ------------------------------------------------------------------------------------

export const getCreator = (handle: string) =>
  call<{ creator: CreatorPage; packs: SharedPackSummary[] }>(`/api/creators/${id(handle)}`);

export const listDiscover = async () => (await call<{ packs: SharedPackSummary[] }>("/api/discover")).packs;

/** Counts a save for Discover's order. Never in the way of the save itself. */
export const recordSave = (packId: string) =>
  call(`/api/packs/${id(packId)}/saves`, { method: "POST" }).catch(() => undefined);

/** The link to a creator page: opens the app, or a web page for public profiles. */
export const creatorLink = (handle: string) => `${getAuthUrl()}${creatorLinkPath(handle)}`;

// --- sticker drops --------------------------------------------------------------------------------------------

export const listDrops = async () => (await call<{ drops: DropInfo[] }>("/api/drops")).drops;

export const leaveDrop = async (sticker: Sticker, at: { latitude: number; longitude: number }) =>
  (await call<{ drop: DropInfo }>("/api/drops", { method: "POST", body: { ...(await imageOf(sticker)), ...at } })).drop;

export const collectDrop = async (dropId: string, at: { latitude: number; longitude: number }) =>
  (await call<{ drop: DropInfo }>(`/api/drops/${id(dropId)}/collect`, { method: "POST", body: at })).drop;

export const pickUpDrop = (dropId: string) => call(`/api/drops/${id(dropId)}`, { method: "DELETE" });
