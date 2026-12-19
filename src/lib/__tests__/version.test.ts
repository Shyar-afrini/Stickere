import { isVersionBelow } from "@/lib/version";

const SOUNDS = [2, 26, 48, 10] as const;

describe("isVersionBelow", () => {
  it.each([
    ["2.26.48.9", true],
    ["2.26.47.99", true],
    ["2.25.99.99", true],
    ["1.99.99.99", true],
    ["2.26", true],
  ])("%s is older than 2.26.48.10", (version, expected) => {
    expect(isVersionBelow(version, SOUNDS)).toBe(expected);
  });

  it.each(["2.26.48.10", "2.26.48.11", "2.26.49.0", "2.27.0.0", "3.0.0.0"])(
    "%s is not older than 2.26.48.10",
    (version) => {
      expect(isVersionBelow(version, SOUNDS)).toBe(false);
    },
  );

  it("compares numerically, not as text", () => {
    expect(isVersionBelow("2.26.48.9", [2, 26, 48, 10])).toBe(true);
    expect(isVersionBelow("2.26.48.100", [2, 26, 48, 10])).toBe(false);
  });

  it("ignores suffixes such as beta tags", () => {
    expect(isVersionBelow("2.26.48.10-beta", SOUNDS)).toBe(false);
    expect(isVersionBelow("2.26.48.9 beta", SOUNDS)).toBe(true);
  });

  it("treats an unreadable version as unknown, not older", () => {
    expect(isVersionBelow("", SOUNDS)).toBe(false);
    expect(isVersionBelow("unknown", SOUNDS)).toBe(false);
  });
});
