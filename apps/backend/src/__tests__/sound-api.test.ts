/**
 * Integration tests for /api/sound: the real route, the real ffmpeg and ffprobe, real audio files. Only the
 * session is faked. The output is checked against WhatsApp's sticker sound rules.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { MAX_SOUND_BYTES, MAX_SOUND_MS, MAX_SOUND_UPLOAD_BYTES } from "@stickere/shared/sound/format";

import { request } from "./helpers";

import { POST } from "@/routes/api/sound";

jest.mock("@/lib/auth/server", () => jest.requireActual("./helpers").authMock());

const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    execFileSync("ffprobe", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

// The route shells out to ffmpeg, as it does on Railway. Without it installed these tests can't say anything.
const describeWithFfmpeg = hasFfmpeg ? describe : describe.skip;
if (!hasFfmpeg) console.warn("ffmpeg/ffprobe not found: /api/sound integration tests skipped.");

let dir: string;
const sample = (name: string, args: string[]) => {
  const file = join(dir, name);
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...args, file]);
  return new Uint8Array(readFileSync(file));
};

/** What ffprobe sees in an encoded sound. */
function probe(bytes: Uint8Array) {
  const file = join(dir, `probe-${Date.now()}.opus`);
  writeFileSync(file, bytes);
  const out = execFileSync("ffprobe", [
    "-v", "error",
    "-show_entries", "format=format_name,duration:stream=codec_name,channels,sample_rate",
    "-of", "json", file,
  ]).toString();
  const json = JSON.parse(out) as {
    format: { format_name: string; duration: string };
    streams: { codec_name: string; channels: number; sample_rate: string }[];
  };
  return { ...json.format, ...json.streams[0], durationMs: Number(json.format.duration) * 1000 };
}

const encode = (body: Uint8Array, query = "", user: string | null = "ana") =>
  POST(request(`/api/sound${query}`, { method: "POST", body, user: user ?? undefined }));

describeWithFfmpeg("/api/sound", () => {
  let longStereoAac: Uint8Array;
  let shortWav: Uint8Array;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "sound-test-"));
    longStereoAac = sample("long.m4a", ["-f", "lavfi", "-i", "sine=frequency=440:duration=15", "-ac", "2", "-c:a", "aac"]);
    shortWav = sample("short.wav", ["-f", "lavfi", "-i", "sine=frequency=660:duration=2"]);
  });

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("refuses a signed-out request", async () => {
    expect((await encode(shortWav, "", null)).status).toBe(401);
  });

  it("turns a recording into mono Ogg Opus at 48 kHz", async () => {
    const response = await encode(shortWav);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("audio/ogg");
    const sound = probe(new Uint8Array(await response.arrayBuffer()));
    expect(sound).toMatchObject({ format_name: "ogg", codec_name: "opus", channels: 1, sample_rate: "48000" });
  });

  it("reports the sound's real length in a header", async () => {
    const response = await encode(shortWav);
    const reported = Number(response.headers.get("x-sound-duration-ms"));
    const measured = probe(new Uint8Array(await response.arrayBuffer())).durationMs;
    expect(reported).toBeGreaterThan(1_900);
    expect(reported).toBeLessThan(2_100);
    expect(Math.abs(reported - measured)).toBeLessThan(5);
  });

  it("cuts a long voice note to under WhatsApp's 10 seconds, and under 256 KB", async () => {
    const response = await encode(longStereoAac);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const sound = probe(bytes);
    expect(sound.durationMs).toBeLessThanOrEqual(MAX_SOUND_MS);
    expect(sound.durationMs).toBeGreaterThan(MAX_SOUND_MS - 500);
    expect(bytes.length).toBeLessThanOrEqual(MAX_SOUND_BYTES);
  });

  it("starts the cut where asked", async () => {
    const response = await encode(longStereoAac, "?start=12000");
    expect(probe(new Uint8Array(await response.arrayBuffer())).durationMs).toBeLessThan(3_200);
  });

  it.each(["?start=-5000", "?start=abc", "?start="])("treats a bad start (%s) as the beginning", async (query) => {
    const response = await encode(shortWav, query);
    expect(response.status).toBe(200);
    expect(Number(response.headers.get("x-sound-duration-ms"))).toBeGreaterThan(1_900);
  });

  it("answers 422 when the start is past the end of the recording", async () => {
    expect((await encode(shortWav, "?start=60000")).status).toBe(422);
  });

  it("answers 400 for an empty body", async () => {
    expect((await encode(new Uint8Array())).status).toBe(400);
  });

  it("answers 422 for bytes that aren't audio", async () => {
    const response = await encode(new TextEncoder().encode("this is not a sound file at all"));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "UNREADABLE" });
  });

  it("answers 413 for an upload over the limit", async () => {
    const response = await encode(new Uint8Array(MAX_SOUND_UPLOAD_BYTES + 1));
    expect(response.status).toBe(413);
  });

  it("leaves no temporary files behind", async () => {
    const { readdirSync } = jest.requireActual<typeof import("node:fs")>("node:fs");
    const before = readdirSync(tmpdir()).filter((name) => name.startsWith("sound-") && !name.startsWith("sound-test-"));
    await encode(shortWav);
    await encode(new TextEncoder().encode("junk"));
    const after = readdirSync(tmpdir()).filter((name) => name.startsWith("sound-") && !name.startsWith("sound-test-"));
    expect(after).toEqual(before);
  });
});
