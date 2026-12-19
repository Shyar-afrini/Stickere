/**
 * WhatsApp's rules for sticker sounds (github.com/WhatsApp/stickers, "Sticker sounds"). Shared by the app, which
 * checks a pack before exporting it, and the `/api/sound` route, which encodes recordings to match.
 *
 * Pure values and functions, no React Native or Node imports.
 */

/** A sound longer than this makes WhatsApp reject the whole pack. */
export const MAX_SOUND_MS = 10_000;
/** WhatsApp's hard limit is 256 KB; it recommends 100 KB. Our 32 kbps mono Opus is about 40 KB for 10 s. */
export const MAX_SOUND_BYTES = 256 * 1024;
export const RECOMMENDED_SOUND_BYTES = 100 * 1024;
/** The only formats WhatsApp takes. Opus plays the same on Android and iOS, so the app only makes Opus. */
export const SOUND_EXTENSIONS = [".opus", ".m4a"] as const;
export const SOUND_EXTENSION = ".opus";
export const SOUND_MIME_TYPE = "audio/ogg";
/** What `/api/sound` accepts to encode: a recording or a shared voice note, before trimming. */
export const MAX_SOUND_UPLOAD_BYTES = 5 * 1024 * 1024;

export type SoundProblem = "missing" | "format" | "too-long" | "too-large";

/** Why a sound would make WhatsApp reject a pack, or `null` when it meets the rules. */
export function soundProblem(sound: {
  path: string;
  durationMs: number | null;
  bytes: number | null;
}): SoundProblem | null {
  if (sound.bytes === null) return "missing";
  const lower = sound.path.toLowerCase();
  if (!SOUND_EXTENSIONS.some((extension) => lower.endsWith(extension)))
    return "format";
  if (sound.durationMs === null || sound.durationMs > MAX_SOUND_MS)
    return "too-long";
  if (sound.bytes > MAX_SOUND_BYTES) return "too-large";
  return null;
}

export const SOUND_PROBLEM_TEXT: Record<SoundProblem, string> = {
  missing: "its sound file is missing",
  format: "its sound isn’t Opus or M4A",
  "too-long": "its sound is longer than 10 seconds",
  "too-large": "its sound is larger than 256 KB",
};
