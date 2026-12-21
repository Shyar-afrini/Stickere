import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { Injectable } from "@nestjs/common";

import { ApiError } from "@/common/api-error";
import { MAX_SOUND_BYTES, MAX_SOUND_MS, MAX_SOUND_UPLOAD_BYTES } from "@stickere/shared/sound/format";

const run = promisify(execFile);
const ENCODE_TIMEOUT_MS = 20_000;
// Opus adds a few ms of padding, so a cut at exactly 10 s probes as 10.006 s. Stay clear of the limit.
const CUT_MS = MAX_SOUND_MS - 100;

class UnreadableSound extends Error {}

/**
 * Turns a recording (or a shared voice note) into a WhatsApp sticker sound: mono Ogg Opus at 32 kbps, loudness
 * normalised, no gaps in its timestamps, cut to 10 s. The filter chain is the one WhatsApp's sticker guide gives.
 * Needs ffmpeg on the server (Railway: `RAILPACK_DEPLOY_APT_PACKAGES=ffmpeg`).
 */
@Injectable()
export class SoundService {
  /** `startMs`: where in the upload the 10 s begin, so a longer voice note can be trimmed. */
  async encode(input: Uint8Array, startMs: number): Promise<{ sound: Buffer; durationMs: number }> {
    if (!input.length) throw new ApiError("EMPTY", 400);
    if (input.length > MAX_SOUND_UPLOAD_BYTES) throw new ApiError("TOO_LARGE", 413);

    const dir = await mkdtemp(join(tmpdir(), "sound-"));
    try {
      const source = join(dir, "input");
      const output = join(dir, "sound.opus");
      await writeFile(source, input);
      await run(
        "ffmpeg",
        [
          "-hide_banner",
          "-loglevel",
          "error",
          "-nostdin",
          "-ss",
          String(startMs / 1000),
          "-i",
          source,
          "-t",
          String(CUT_MS / 1000),
          "-vn",
          "-ac",
          "1",
          "-af",
          "loudnorm,aresample=48000:async=1:first_pts=0",
          "-c:a",
          "libopus",
          "-b:a",
          "32k",
          "-map_metadata",
          "-1",
          "-f",
          "ogg",
          output,
        ],
        { timeout: ENCODE_TIMEOUT_MS },
      ).catch(() => {
        throw new UnreadableSound();
      });

      const { stdout } = await run(
        "ffprobe",
        ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", output],
        { timeout: ENCODE_TIMEOUT_MS },
      ).catch(() => {
        // An empty result (e.g. `start` past the end of the recording) can't be probed: nothing usable came out.
        throw new UnreadableSound();
      });
      const durationMs = Math.round(Number(stdout.trim()) * 1000);
      const sound = await readFile(output);
      if (!durationMs || !sound.length) throw new UnreadableSound();
      if (sound.length > MAX_SOUND_BYTES || durationMs > MAX_SOUND_MS) throw new ApiError("TOO_LARGE", 413);
      return { sound, durationMs };
    } catch (error) {
      if (error instanceof UnreadableSound) throw new ApiError("UNREADABLE", 422);
      throw error;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}
