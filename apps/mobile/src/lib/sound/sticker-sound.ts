import { fetch } from "expo/fetch";
import { Directory, File, Paths } from "expo-file-system";

import { getAuthClient } from "@/lib/auth/client";
import { ACCOUNTS_ENABLED, getAuthUrl } from "@/lib/auth/config";

import { MAX_SOUND_UPLOAD_BYTES, SOUND_EXTENSION } from "@stickere/shared/sound/format";

/** A sound ready to save with a sticker: an Opus file in the cache, and its length. */
export type EncodedSound = { uri: string; durationMs: number };

export class SoundError extends Error {
  constructor(
    readonly code:
      | "ACCOUNTS_OFF"
      | "UNAUTHORIZED"
      | "TOO_LARGE"
      | "UNREADABLE"
      | "NETWORK"
      | "UNKNOWN",
  ) {
    super(code);
  }
}

export const SOUND_ERROR_TEXT: Record<SoundError["code"], string> = {
  ACCOUNTS_OFF: "Sounds need an account, which this build doesn’t have.",
  UNAUTHORIZED: "Sign in to add sounds to stickers.",
  TOO_LARGE: "This recording is too large. Try a shorter one.",
  UNREADABLE: "This file isn’t a sound Stickerê can read.",
  NETWORK: "Couldn’t reach Stickerê. Check your connection and try again.",
  UNKNOWN: "Couldn’t make the sound. Please try again.",
};

/**
 * Sends a recording (or an imported voice note) to `/api/sound`, which encodes it the way WhatsApp wants
 * (mono Ogg Opus, 32 kbps, at most 10 s from `startMs`). Encoding on the server keeps every sound identical on
 * Android and iOS; the recording itself never leaves the request.
 */
export async function encodeSound(
  sourceUri: string,
  startMs = 0,
): Promise<EncodedSound> {
  if (!ACCOUNTS_ENABLED) throw new SoundError("ACCOUNTS_OFF");
  const source = new File(sourceUri);
  if (source.size > MAX_SOUND_UPLOAD_BYTES) throw new SoundError("TOO_LARGE");
  const body = await source.bytes();

  let response: Awaited<ReturnType<typeof fetch>>;
  try {
    response = await fetch(
      `${getAuthUrl()}/api/sound?start=${Math.round(startMs)}`,
      {
        method: "POST",
        body: body as Uint8Array<ArrayBuffer>,
        headers: {
          cookie: await getAuthClient().getCookie(),
          "content-type": "application/octet-stream",
        },
        credentials: "omit",
      },
    );
  } catch {
    throw new SoundError("NETWORK");
  }
  if (response.status === 401) throw new SoundError("UNAUTHORIZED");
  if (response.status === 413) throw new SoundError("TOO_LARGE");
  if (response.status === 400 || response.status === 422)
    throw new SoundError("UNREADABLE");
  if (!response.ok) throw new SoundError("UNKNOWN");

  const durationMs = Number(response.headers.get("x-sound-duration-ms"));
  const file = new File(Paths.cache, `sound-${Date.now()}${SOUND_EXTENSION}`);
  file.create({ overwrite: true });
  file.write(new Uint8Array(await response.arrayBuffer()));
  return { uri: file.uri, durationMs };
}

/** Copies an encoded sound next to the sticker images and returns its path relative to the documents folder. */
export function saveStickerSound(sourceUri: string) {
  const directory = new Directory(Paths.document, "stickers");
  directory.create({ intermediates: true, idempotent: true });
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${SOUND_EXTENSION}`;
  new File(sourceUri).copy(new File(directory, name));
  return `stickers/${name}`;
}

export const getSoundUri = (path: string) => new File(Paths.document, path).uri;

/** Size of a stored sound in bytes, or `null` when the file is gone. */
export function soundBytes(path: string) {
  const file = new File(Paths.document, path);
  return file.exists ? file.size : null;
}
