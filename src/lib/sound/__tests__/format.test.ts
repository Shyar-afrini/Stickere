import {
  MAX_SOUND_BYTES,
  MAX_SOUND_MS,
  SOUND_PROBLEM_TEXT,
  soundProblem,
} from "@/lib/sound/format";

const good = { path: "stickers/a.opus", durationMs: 4_000, bytes: 40 * 1024 };

describe("soundProblem", () => {
  it("accepts a sound that meets WhatsApp's rules", () => {
    expect(soundProblem(good)).toBeNull();
  });

  it("accepts .m4a as well as .opus, in any letter case", () => {
    expect(soundProblem({ ...good, path: "stickers/a.m4a" })).toBeNull();
    expect(soundProblem({ ...good, path: "stickers/a.OPUS" })).toBeNull();
  });

  it("reports a missing file before anything else", () => {
    expect(soundProblem({ ...good, path: "stickers/a.mp3", bytes: null })).toBe("missing");
  });

  it.each(["stickers/a.mp3", "stickers/a.ogg", "stickers/a.wav", "stickers/opus", "stickers/a.opus.txt"])(
    "rejects %s as the wrong format",
    (path) => {
      expect(soundProblem({ ...good, path })).toBe("format");
    },
  );

  describe("length", () => {
    it("accepts exactly 10 seconds", () => {
      expect(soundProblem({ ...good, durationMs: MAX_SOUND_MS })).toBeNull();
    });
    it("rejects 1 ms over 10 seconds", () => {
      expect(soundProblem({ ...good, durationMs: MAX_SOUND_MS + 1 })).toBe("too-long");
    });
    it("rejects an unknown length", () => {
      expect(soundProblem({ ...good, durationMs: null })).toBe("too-long");
    });
  });

  describe("size", () => {
    it("accepts exactly 256 KB", () => {
      expect(soundProblem({ ...good, bytes: MAX_SOUND_BYTES })).toBeNull();
    });
    it("rejects one byte over 256 KB", () => {
      expect(soundProblem({ ...good, bytes: MAX_SOUND_BYTES + 1 })).toBe("too-large");
    });
    it("accepts an empty file as far as size goes", () => {
      expect(soundProblem({ ...good, bytes: 0 })).toBeNull();
    });
  });

  it("has a message for every problem", () => {
    for (const problem of ["missing", "format", "too-long", "too-large"] as const) {
      expect(SOUND_PROBLEM_TEXT[problem]).toMatch(/\S/);
    }
  });
});
