/**
 * Rules for friends and shared packs that the app and the server both check. Pure functions, no React Native or
 * Node imports, so the `/api/friends` and `/api/packs` routes and the screens agree on every limit.
 */

/** A @handle: 3 to 20 lowercase letters, digits, dots or underscores, starting with a letter or digit. */
const HANDLE = /^[a-z0-9][a-z0-9._]{2,19}$/;

/** The handle as it would be stored: trimmed, without a leading @, lowercase. */
export const normalizeHandle = (input: string) => input.trim().replace(/^@/, "").toLowerCase();

export const isValidHandle = (handle: string) => HANDLE.test(handle) && !handle.includes("..");

/** A first handle made from a display name ("Shyar Afrini" → "shyarafrini"), before any digits are added. */
export function handleBase(name: string) {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 14);
  return base.length >= 3 ? base : `sticker${base}`;
}

/** Invite codes: 10 characters with no look-alikes (no 0/O, 1/l/I), from random bytes. */
const CODE_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
export const INVITE_CODE_LENGTH = 10;
export const makeInviteCode = (random: Uint8Array) =>
  Array.from(random.subarray(0, INVITE_CODE_LENGTH), (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
export const isInviteCode = (code: string) =>
  code.length === INVITE_CODE_LENGTH && [...code].every((char) => CODE_ALPHABET.includes(char));

/** WhatsApp takes at most 30 stickers in a pack, so a shared pack stops there too. */
export const MAX_SHARED_STICKERS = 30;
export const MAX_SHARED_PACKS = 50;
/** Images are compacted to WebP on the device (about 100 KB); this only stops a runaway upload. */
export const MAX_SHARED_IMAGE_BYTES = 1024 * 1024;
export const MAX_PACK_NAME = 60;
export const MAX_STICKER_NAME = 60;
export const MAX_EMOJIS = 3;
export const MAX_REPORT_REASON = 500;
/** Friend requests someone can leave waiting at once, so nobody can spam the whole user list. */
export const MAX_PENDING_REQUESTS = 50;
export const MAX_REPORTS_PER_DAY = 20;

export const SHARED_IMAGE_TYPES = ["image/webp", "image/png", "image/gif"] as const;
export type SharedImageType = (typeof SHARED_IMAGE_TYPES)[number];

/** Whether the bytes really are the image type they claim, from their first bytes. */
export function imageMatchesType(bytes: Uint8Array, mimeType: string) {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  switch (mimeType) {
    case "image/webp":
      return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    case "image/png":
      return bytes[0] === 0x89 && ascii(1, 4) === "PNG";
    case "image/gif":
      return ascii(0, 4) === "GIF8";
    default:
      return false;
  }
}

/** Sticker sounds are Ogg Opus, which starts with an Ogg page ("OggS"). */
export const isOggFile = (bytes: Uint8Array) => String.fromCharCode(...bytes.subarray(0, 4)) === "OggS";

export type Visibility = "friends" | "public";

export type FriendStatus = "friends" | "requested" | "incoming" | "none";

export type ReportKind = "user" | "pack" | "sticker" | "entry";
export const REPORT_REASONS = [
  "Spam",
  "Nudity or sexual content",
  "Hate or harassment",
  "Violence",
  "Someone else’s content",
  "Something else",
] as const;

/** A friend or another person as the API shows them: never their email. */
export type Person = { id: string; name: string; handle: string };

export type SharedPackSummary = {
  id: string;
  name: string;
  visibility: Visibility;
  friendsCanAdd: boolean;
  /** Shown in Discover (only while public and the owner's profile is public). */
  listed: boolean;
  /** Hidden after reports; only its owner sees it. */
  hidden: boolean;
  saveCount: number;
  owner: Person;
  isMine: boolean;
  stickerCount: number;
  coverStickerId: string | null;
  updatedAt: string;
};

export type SharedStickerInfo = {
  id: string;
  name: string;
  emojis: string[];
  mimeType: string;
  width: number;
  height: number;
  soundDurationMs: number | null;
  author: Person;
  remixOf: Person | null;
  position: number;
  createdAt: string;
};

export type SharedPackDetail = SharedPackSummary & {
  canAdd: boolean;
  stickers: SharedStickerInfo[];
};

/** Paths of a shared pack's files on the server, also used for the web preview. */
export const stickerImagePath = (packId: string, stickerId: string) =>
  `/api/packs/${packId}/stickers/${stickerId}/image`;
export const stickerSoundPath = (packId: string, stickerId: string) =>
  `/api/packs/${packId}/stickers/${stickerId}/sound`;
/** Links people send: open the app when it is installed, otherwise a page with the store buttons. */
export const packLinkPath = (packId: string) => `/p/${packId}`;
export const inviteLinkPath = (code: string) => `/f/${code}`;
