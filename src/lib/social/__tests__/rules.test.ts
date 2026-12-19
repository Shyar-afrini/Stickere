import {
  INVITE_CODE_LENGTH,
  handleBase,
  imageMatchesType,
  isInviteCode,
  isOggFile,
  isValidHandle,
  makeInviteCode,
  normalizeHandle,
} from "@/lib/social/rules";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("handles", () => {
  it("normalises what people type", () => {
    expect(normalizeHandle("  @Shyar.Afrini ")).toBe("shyar.afrini");
  });

  it.each(["ana", "shyar_afrini", "a.b.c", "x2y", "a".repeat(20)])("accepts %s", (handle) => {
    expect(isValidHandle(handle)).toBe(true);
  });

  it.each(["ab", "a".repeat(21), "_ana", ".ana", "an a", "ana..b", "Ana", "anä", "ana!"])("refuses %s", (handle) => {
    expect(isValidHandle(handle)).toBe(false);
  });

  it("makes a first handle from a display name", () => {
    expect(handleBase("Shyar Afrini")).toBe("shyarafrini");
    expect(handleBase("Zoë")).toBe("zoe");
    expect(handleBase("Al")).toBe("stickeral");
    expect(handleBase("شيار")).toBe("sticker");
    expect(handleBase("A very long display name indeed")).toHaveLength(14);
    for (const name of ["Shyar Afrini", "Zoë", "Al", "شيار", "😀😀😀"]) {
      expect(isValidHandle(handleBase(name))).toBe(true);
    }
  });
});

describe("invite codes", () => {
  it("are 10 unambiguous characters", () => {
    const code = makeInviteCode(new Uint8Array(16).map((_, index) => index * 17));
    expect(code).toHaveLength(INVITE_CODE_LENGTH);
    expect(code).not.toMatch(/[01ilo]/);
    expect(isInviteCode(code)).toBe(true);
  });

  it("refuses anything else", () => {
    expect(isInviteCode("short")).toBe(false);
    expect(isInviteCode("abcdefghi1")).toBe(false); // 1 is not in the alphabet
    expect(isInviteCode("../../etc/")).toBe(false);
  });
});

describe("file checks", () => {
  const webp = new Uint8Array([...bytes("RIFF"), 0, 0, 0, 0, ...bytes("WEBPVP8 ")]);
  const png = new Uint8Array([0x89, ...bytes("PNG"), 13, 10, 26, 10]);
  const gif = bytes("GIF89a......");

  it("recognises each image type by its first bytes", () => {
    expect(imageMatchesType(webp, "image/webp")).toBe(true);
    expect(imageMatchesType(png, "image/png")).toBe(true);
    expect(imageMatchesType(gif, "image/gif")).toBe(true);
  });

  it("refuses a file whose bytes don't match its label", () => {
    expect(imageMatchesType(png, "image/webp")).toBe(false);
    expect(imageMatchesType(webp, "image/gif")).toBe(false);
    expect(imageMatchesType(bytes("<svg></svg>"), "image/svg+xml")).toBe(false);
    expect(imageMatchesType(new Uint8Array(), "image/png")).toBe(false);
  });

  it("knows an Ogg sound", () => {
    expect(isOggFile(bytes("OggS\0\x02"))).toBe(true);
    expect(isOggFile(bytes("ID3\x04"))).toBe(false);
  });
});
