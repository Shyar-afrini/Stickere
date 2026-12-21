import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { getRequestUser } from "@/lib/auth/server";
import {
  MAX_SOUND_BYTES,
  MAX_SOUND_MS,
  MAX_SOUND_UPLOAD_BYTES,
  SOUND_MIME_TYPE,
} from "@stickere/shared/sound/format";

const run = promisify(execFile);
const ENCODE_TIMEOUT_MS = 20_000;
// Opus adds a few ms of padding, so a cut at exactly 10 s probes as 10.006 s. Stay clear of the limit.
const CUT_MS = MAX_SOUND_MS - 100;

/**
 * Turns a recording (or a shared voice note) into a WhatsApp sticker sound: mono Ogg Opus at 32 kbps, loudness
 * normalised, no gaps in its timestamps, cut to 10 s. The filter chain is the one WhatsApp's sticker guide gives.
 * Needs ffmpeg on the server (Railway: `RAILPACK_DEPLOY_APT_PACKAGES=ffmpeg`).
 *
 * Optional query `start` (ms): where in the upload the 10 s begin, so a longer voice note can be trimmed.
 * Answers the Opus bytes, with the sound's length in the `X-Sound-Duration-Ms` header.
 */
export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_SOUND_UPLOAD_BYTES) {
    return Response.json({ error: "TOO_LARGE" }, { status: 413 });
  }
  const input = new Uint8Array(await request.arrayBuffer());
  if (!input.length) return Response.json({ error: "EMPTY" }, { status: 400 });
  if (input.length > MAX_SOUND_UPLOAD_BYTES) {
    return Response.json({ error: "TOO_LARGE" }, { status: 413 });
  }
  const start = Math.max(
    0,
    Number(new URL(request.url).searchParams.get("start")) || 0,
  );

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
        String(start / 1000),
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
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "csv=p=0",
        output,
      ],
      { timeout: ENCODE_TIMEOUT_MS },
    ).catch(() => {
      // An empty result (e.g. `start` past the end of the recording) can't be probed: nothing usable came out.
      throw new UnreadableSound();
    });
    const durationMs = Math.round(Number(stdout.trim()) * 1000);
    const sound = await readFile(output);
    if (!durationMs || !sound.length) throw new UnreadableSound();
    if (sound.length > MAX_SOUND_BYTES || durationMs > MAX_SOUND_MS) {
      return Response.json({ error: "TOO_LARGE" }, { status: 413 });
    }

    return new Response(sound, {
      headers: {
        "Content-Type": SOUND_MIME_TYPE,
        "X-Sound-Duration-Ms": String(durationMs),
      },
    });
  } catch (error) {
    if (error instanceof UnreadableSound) {
      return Response.json({ error: "UNREADABLE" }, { status: 422 });
    }
    throw error;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

class UnreadableSound extends Error {}
