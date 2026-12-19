import { parseEmojis } from "@/lib/emoji";

describe("parseEmojis", () => {
  it("keeps emoji and drops other text", () => {
    expect(parseEmojis("hi 😀 there 🎉")).toEqual(["😀", "🎉"]);
  });

  it("stops at three by default, as WhatsApp allows", () => {
    expect(parseEmojis("😀😁😂🤣😃")).toEqual(["😀", "😁", "😂"]);
  });

  it("honours a custom limit", () => {
    expect(parseEmojis("😀😁😂", 1)).toEqual(["😀"]);
  });

  it("keeps skin tones and ZWJ sequences whole", () => {
    expect(parseEmojis("👍🏽👨‍👩‍👧")).toEqual(["👍🏽", "👨‍👩‍👧"]);
  });

  it("reads a flag as one emoji and drops a lone regional indicator", () => {
    expect(parseEmojis("🇮🇶")).toEqual(["🇮🇶"]);
    expect(parseEmojis("🇮 x")).toEqual([]);
  });

  it("counts keycaps but not plain digits", () => {
    expect(parseEmojis("1️⃣ 2 #")).toEqual(["1️⃣"]);
  });

  it("returns nothing for empty or emoji-free text", () => {
    expect(parseEmojis("")).toEqual([]);
    expect(parseEmojis("no emoji here 123")).toEqual([]);
  });
});
