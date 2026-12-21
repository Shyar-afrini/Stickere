import type { Pack, Sticker } from "@/db/schema";

import { Platform } from "react-native";

import {
  ShareError,
  sharePack,
  soundIssues,
  whatsAppDropsSounds,
} from "@/lib/sticker-share";

// The native module and the file system are replaced: these tests cover what the app sends, not the native side.
jest.mock("../../../modules/sticker-kit", () => ({
  isInstalled: jest.fn(async () => true),
  installedVersion: jest.fn(async (): Promise<string | null> => "2.26.48.10"),
  shareToWhatsApp: jest.fn(async () => {}),
  shareToTelegram: jest.fn(async () => {}),
}));
jest.mock("@/lib/sound/sticker-sound", () => {
  const sizes = new Map<string, number>();
  return {
    sizes,
    getSoundUri: (path: string) => `file:///docs/${path}`,
    soundBytes: (path: string) => sizes.get(path) ?? null,
  };
});
jest.mock("@/lib/sticker-storage", () => ({
  getStickerUri: (path: string) => `file:///docs/${path}`,
}));

const mockKit = jest.requireMock("../../../modules/sticker-kit") as Record<
  "isInstalled" | "installedVersion" | "shareToWhatsApp" | "shareToTelegram",
  jest.Mock
>;
const mockSizes = (
  jest.requireMock("@/lib/sound/sticker-sound") as { sizes: Map<string, number> }
).sizes;

const pack = { id: 7, name: "Trip", author: null } as unknown as Pack;

let nextId = 1;
function sticker(overrides: Partial<Sticker> = {}): Sticker {
  const id = nextId++;
  return {
    id,
    name: `Sticker ${id}`,
    path: `stickers/${id}.webp`,
    emojis: ["😀"],
    isAnimated: false,
    soundPath: null,
    soundDurationMs: null,
    ...overrides,
  } as Sticker;
}

function withSound(durationMs = 3_000, bytes = 40_000, extension = ".opus") {
  const path = `stickers/sound-${nextId}${extension}`;
  mockSizes.set(path, bytes);
  return sticker({ soundPath: path, soundDurationMs: durationMs });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSizes.clear();
});

describe("soundIssues", () => {
  it("ignores silent stickers and good sounds", () => {
    expect(soundIssues([sticker(), withSound()])).toEqual([]);
  });

  it("names each sticker whose sound breaks a rule, with the reason", () => {
    const long = withSound(10_001);
    const large = withSound(3_000, 300 * 1024);
    const wav = withSound(3_000, 1_000, ".wav");
    const gone = sticker({ soundPath: "stickers/missing.opus", soundDurationMs: 1_000 });
    const issues = soundIssues([sticker(), long, large, wav, gone]);
    expect(issues.map(({ sticker: s, problem }) => [s.id, problem])).toEqual([
      [long.id, "too-long"],
      [large.id, "too-large"],
      [wav.id, "format"],
      [gone.id, "missing"],
    ]);
  });
});

describe("sharePack to WhatsApp", () => {
  it("sends each sticker's sound with it, and none for silent stickers", async () => {
    const voiced = withSound();
    await sharePack("whatsapp", pack, [voiced, sticker(), sticker()]);
    const sent = mockKit.shareToWhatsApp.mock.calls[0][0] as {
      identifier: string;
      stickers: { uri: string; soundUri?: string }[];
    };
    expect(sent.identifier).toBe("pack-7");
    expect(sent.stickers[0].soundUri).toBe(`file:///docs/${voiced.soundPath}`);
    expect(sent.stickers[1]).not.toHaveProperty("soundUri");
  });

  it("refuses a pack with a bad sound instead of letting WhatsApp reject it", async () => {
    await expect(
      sharePack("whatsapp", pack, [withSound(12_000), sticker(), sticker()]),
    ).rejects.toThrow(ShareError);
    expect(mockKit.shareToWhatsApp).not.toHaveBeenCalled();
  });

  it.each([
    [2, "at least 3"],
    [31, "at most 30"],
  ])("refuses %d stickers (%s)", async (count, message) => {
    const stickers = Array.from({ length: count }, () => sticker());
    await expect(sharePack("whatsapp", pack, stickers)).rejects.toThrow(message);
  });

  it("accepts exactly 3 and exactly 30 stickers", async () => {
    await sharePack("whatsapp", pack, Array.from({ length: 3 }, () => sticker()));
    await sharePack("whatsapp", pack, Array.from({ length: 30 }, () => sticker()));
    expect(mockKit.shareToWhatsApp).toHaveBeenCalledTimes(2);
  });

  it("gives a sticker without emoji a fallback, and keeps at most three", async () => {
    await sharePack("whatsapp", pack, [
      sticker({ emojis: [] }),
      sticker({ emojis: ["1", "2", "3", "4"] }),
      sticker(),
    ]);
    const sent = mockKit.shareToWhatsApp.mock.calls[0][0] as { stickers: { emojis: string[] }[] };
    expect(sent.stickers[0].emojis).toEqual(["🙂"]);
    expect(sent.stickers[1].emojis).toEqual(["1", "2", "3"]);
  });
});

describe("sharePack to Telegram", () => {
  it("leaves sounds out, since Telegram packs can't carry them", async () => {
    await sharePack("telegram", pack, [withSound()]);
    const sent = mockKit.shareToTelegram.mock.calls[0][0] as { stickers: object[] };
    expect(sent.stickers[0]).not.toHaveProperty("soundUri");
  });

  it("needs at least one sticker", async () => {
    await expect(sharePack("telegram", pack, [])).rejects.toThrow(ShareError);
  });
});

describe("whatsAppDropsSounds", () => {
  const onAndroid = (run: () => Promise<void>) => async () => {
    const original = Platform.OS;
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    try {
      await run();
    } finally {
      Object.defineProperty(Platform, "OS", { value: original, configurable: true });
    }
  };

  it("is false on iOS, where the version can't be read", async () => {
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
    await expect(whatsAppDropsSounds()).resolves.toBe(false);
  });

  it(
    "is true for WhatsApp older than 2.26.48.10 on Android",
    onAndroid(async () => {
      mockKit.installedVersion.mockResolvedValueOnce("2.26.48.9");
      await expect(whatsAppDropsSounds()).resolves.toBe(true);
    }),
  );

  it(
    "is false for 2.26.48.10 and for an unknown version",
    onAndroid(async () => {
      mockKit.installedVersion.mockResolvedValueOnce("2.26.48.10");
      await expect(whatsAppDropsSounds()).resolves.toBe(false);
      mockKit.installedVersion.mockResolvedValueOnce(null);
      await expect(whatsAppDropsSounds()).resolves.toBe(false);
    }),
  );
});
