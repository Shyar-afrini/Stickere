import { fetch } from "expo/fetch";
import { File, Paths } from "expo-file-system";

import type { Pack, Sticker } from "@/db/schema";
import { setPackShared, setStickerShared } from "@/db/mutations";
import { getAuthClient } from "@/lib/auth/client";
import { getAuthUrl } from "@/lib/auth/config";

import {
  inviteLinkPath,
  packLinkPath,
  stickerImagePath,
  stickerSoundPath,
  type FriendStatus,
  type Person,
  type ReportKind,
  type SharedPackDetail,
  type SharedPackSummary,
  type SharedStickerInfo,
  type Visibility,
} from "@stickere/shared/social/rules";
import { planSync } from "./sync";

/** The app's side of `/api/friends`, `/api/packs` and friends: plain fetches with the Better Auth session cookie. */

export type SocialErrorCode =
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "HANDLE_TAKEN"
  | "INVALID_HANDLE"
  | "PACK_FULL"
  | "TOO_MANY_REQUESTS"
  | "TOO_MANY_PACKS"
  | "TOO_MANY_REPORTS"
  | "TOO_LARGE"
  | "SELF"
  | "INVALID_BIO"
  | "OWN_ENTRY"
  | "CHALLENGE_ENDED"
  | "TOO_MANY_DROPS"
  | "TOO_FAR"
  | "OWN_DROP"
  | "INVALID_LOCATION"
  | "NETWORK"
  | "UNKNOWN";

export class SocialError extends Error {
  constructor(readonly code: SocialErrorCode) {
    super(code);
  }
}

/** What to tell people for each failure, in the app's voice. */
export const SOCIAL_ERROR_TEXT: Record<SocialErrorCode, string> = {
  UNAUTHORIZED: "Sign in again to see your friends.",
  NOT_FOUND: "Couldn’t find that. It may have been removed.",
  FORBIDDEN: "Only the owner can add stickers to this pack.",
  HANDLE_TAKEN: "Someone already has that name. Try another.",
  INVALID_HANDLE: "Use 3 to 20 letters, numbers, dots or underscores.",
  PACK_FULL: "This pack already has 30 stickers, the most WhatsApp allows.",
  TOO_MANY_REQUESTS: "You have a lot of requests waiting. Try again once some are answered.",
  TOO_MANY_PACKS: "You’ve shared the most packs you can. Stop sharing one to share another.",
  TOO_MANY_REPORTS: "Thanks. You’ve sent a lot of reports today; try again tomorrow.",
  TOO_LARGE: "This sticker is too big to share.",
  SELF: "That’s you!",
  INVALID_BIO: "Keep your bio to 160 characters.",
  OWN_ENTRY: "You can’t vote for your own sticker.",
  CHALLENGE_ENDED: "This challenge has ended. Try this week’s!",
  TOO_MANY_DROPS: "You have 20 stickers on the map already. Pick one up to leave another.",
  TOO_FAR: "Get closer to collect this sticker.",
  OWN_DROP: "You left this one!",
  INVALID_LOCATION: "Couldn’t get your location. Try again outside.",
  NETWORK: "You’re offline. Check your connection and try again.",
  UNKNOWN: "Something went wrong. Try again.",
};

const KNOWN = new Set(Object.keys(SOCIAL_ERROR_TEXT));

export async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const cookie = await getAuthClient().getCookie();
  let response: Awaited<ReturnType<typeof fetch>>;
  try {
    response = await fetch(`${getAuthUrl()}${path}`, {
      method: init.method ?? "GET",
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      headers: { cookie, "content-type": "application/json" },
      credentials: "omit",
    });
  } catch {
    throw new SocialError("NETWORK");
  }
  if (response.ok) return (await response.json()) as T;
  const { error } = (await response.json().catch(() => ({}))) as { error?: string };
  throw new SocialError(error && KNOWN.has(error) ? (error as SocialErrorCode) : response.status === 401 ? "UNAUTHORIZED" : "UNKNOWN");
}

// --- people --------------------------------------------------------------------------------------------------

export type Profile = Person & { inviteCode: string; isPublic: boolean; bio: string; invitesJoined: number };
export type FriendLists = Record<"friends" | "incoming" | "outgoing" | "blocked", Person[]>;
export type FriendAction = "accept" | "decline" | "cancel" | "remove" | "block" | "unblock";

export const getProfile = async () => (await call<{ profile: Profile }>("/api/profile")).profile;
export const setHandle = async (handle: string) =>
  (await call<{ profile: Profile }>("/api/profile", { method: "PUT", body: { handle } })).profile;
export const updateProfile = async (changes: Partial<{ bio: string; isPublic: boolean }>) =>
  (await call<{ profile: Profile }>("/api/profile", { method: "PUT", body: changes })).profile;
export const listFriends = () => call<FriendLists>("/api/friends");
export const addFriend = async (by: { handle: string } | { code: string }) =>
  (await call<{ status: FriendStatus }>("/api/friends", { method: "POST", body: by })).status;
export const friendAction = (id: string, action: FriendAction) =>
  call<{ status: string }>(`/api/friends/${encodeURIComponent(id)}`, { method: "POST", body: { action } });
export const report = (kind: ReportKind, targetId: string, reason: string) =>
  call("/api/reports", { method: "POST", body: { kind, targetId, reason } });

/** The link that adds you as a friend when someone opens it. */
export const inviteLink = (code: string) => `${getAuthUrl()}${inviteLinkPath(code)}`;

// --- push ----------------------------------------------------------------------------------------------------

export const registerPushToken = (token: string, platform: "ios" | "android") =>
  call("/api/push-token", { method: "PUT", body: { token, platform } });
export const unregisterPushToken = (token: string) =>
  call("/api/push-token", { method: "DELETE", body: { token } });

// --- shared packs --------------------------------------------------------------------------------------------

export const listSharedPacks = async () => (await call<{ packs: SharedPackSummary[] }>("/api/packs")).packs;
export const getSharedPack = async (id: string) =>
  (await call<{ pack: SharedPackDetail }>(`/api/packs/${encodeURIComponent(id)}`)).pack;
export const updateSharedPack = async (
  id: string,
  changes: Partial<{ name: string; visibility: Visibility; friendsCanAdd: boolean; listed: boolean }>,
) => (await call<{ pack: SharedPackDetail }>(`/api/packs/${encodeURIComponent(id)}`, { method: "PATCH", body: changes })).pack;
export const deleteSharedSticker = (packId: string, stickerId: string) =>
  call(`/api/packs/${encodeURIComponent(packId)}/stickers/${encodeURIComponent(stickerId)}`, { method: "DELETE" });

/** The link to send people: opens the pack in the app, or a web page with the store buttons. */
export const packLink = (id: string) => `${getAuthUrl()}${packLinkPath(id)}`;

/** An `<Image>` source for a shared sticker: the session cookie goes along because friends-only files need it. */
export async function stickerImageSource(packId: string, stickerId: string) {
  const cookie = await getAuthClient().getCookie();
  return { uri: `${getAuthUrl()}${stickerImagePath(packId, stickerId)}`, headers: { cookie } };
}

export const readBase64 = (path: string) => new File(Paths.document, path).base64();

/** Uploads one local sticker into a shared pack, with its sound and credit. */
export async function uploadSticker(packId: string, sticker: Sticker) {
  const body = {
    name: sticker.name,
    emojis: sticker.emojis,
    mimeType: sticker.mimeType,
    width: sticker.width,
    height: sticker.height,
    image: await readBase64(sticker.path),
    ...(sticker.soundPath && {
      sound: await readBase64(sticker.soundPath),
      soundDurationMs: sticker.soundDurationMs,
    }),
    ...(sticker.remixOfId && { remixOf: sticker.remixOfId }),
  };
  const out = await call<{ sticker: SharedStickerInfo; pack: SharedPackDetail }>(
    `/api/packs/${encodeURIComponent(packId)}/stickers`,
    { method: "POST", body },
  );
  return out;
}

/**
 * Shares a local pack with friends, or brings its shared copy up to date: stickers added since are uploaded, and
 * ones deleted or changed on this phone are removed from the shared copy. Stickers friends added are left alone.
 * Reports progress as (done, total).
 */
export async function publishPack(
  pack: Pack,
  stickers: Sticker[],
  options: { visibility: Visibility; friendsCanAdd: boolean; listed?: boolean },
  onProgress?: (done: number, total: number) => void,
) {
  let shared: SharedPackDetail | null = null;
  if (pack.sharedId) {
    try {
      shared = await updateSharedPack(pack.sharedId, { name: pack.name, ...options });
    } catch (error) {
      // Deleted on the server (or from another phone): share it again from scratch.
      if (!(error instanceof SocialError && error.code === "NOT_FOUND")) throw error;
      setPackShared(pack.id, null);
      stickers = stickers.map((sticker) => ({ ...sticker, sharedId: null }));
    }
  }
  if (!shared) {
    shared = (
      await call<{ pack: SharedPackDetail }>("/api/packs", {
        method: "POST",
        body: { name: pack.name, ...options },
      })
    ).pack;
    setPackShared(pack.id, shared.id);
  }

  const { remove: stale, upload: fresh } = planSync(stickers, shared);
  const total = stale.length + fresh.length;
  let done = 0;
  onProgress?.(done, total);
  const sharedId = shared.id;
  for (const sticker of stale) {
    await deleteSharedSticker(sharedId, sticker.id);
    onProgress?.(++done, total);
  }
  for (const sticker of fresh) {
    const out = await uploadSticker(sharedId, sticker);
    setStickerShared(sticker.id, out.sticker.id);
    shared = out.pack;
    onProgress?.(++done, total);
  }
  return shared;
}

/** Stops sharing a pack: the server copy goes, the pack on this phone stays. */
export async function unpublishPack(pack: Pack) {
  if (pack.sharedId) {
    try {
      await call(`/api/packs/${encodeURIComponent(pack.sharedId)}`, { method: "DELETE" });
    } catch (error) {
      if (!(error instanceof SocialError && error.code === "NOT_FOUND")) throw error;
    }
  }
  setPackShared(pack.id, null);
}

/** Downloads a file from the server (with the session cookie) into the cache; returns its local URI. */
export async function downloadToCache(path: string, fileName: string) {
  const cookie = await getAuthClient().getCookie();
  let response: Awaited<ReturnType<typeof fetch>>;
  try {
    response = await fetch(`${getAuthUrl()}${path}`, { headers: { cookie }, credentials: "omit" });
  } catch {
    throw new SocialError("NETWORK");
  }
  if (!response.ok) throw new SocialError(response.status === 404 ? "NOT_FOUND" : "UNKNOWN");
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  file.write(new Uint8Array(await response.arrayBuffer()));
  return file.uri;
}

export const imageExtension = (mimeType: string) =>
  mimeType === "image/gif" ? ".gif" : mimeType === "image/png" ? ".png" : ".webp";

/** Downloads a shared sticker's image (and sound) into the cache, ready for the editor or `createSticker`. */
export async function downloadSticker(packId: string, sticker: SharedStickerInfo) {
  const imageUri = await downloadToCache(
    stickerImagePath(packId, sticker.id),
    `shared-${sticker.id}${imageExtension(sticker.mimeType)}`,
  );
  const soundUri = sticker.soundDurationMs
    ? await downloadToCache(stickerSoundPath(packId, sticker.id), `shared-${sticker.id}.opus`)
    : null;
  return { imageUri, soundUri };
}
