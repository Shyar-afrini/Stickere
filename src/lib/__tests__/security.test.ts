// An in-memory mockKeychain and real SHA-256, so the PIN logic runs as it does on a phone.
const mockKeychain = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  getItem: (key: string) => mockKeychain.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    mockKeychain.set(key, value);
  },
}));
jest.mock("expo-crypto", () => {
  const crypto = jest.requireActual<typeof import("node:crypto")>("node:crypto");
  return {
    CryptoDigestAlgorithm: { SHA256: "SHA-256" },
    digestStringAsync: async (_: string, text: string) =>
      crypto.createHash("sha256").update(text).digest("hex"),
    randomUUID: () => crypto.randomUUID(),
  };
});
jest.mock("expo-local-authentication", () => ({}));

type Security = typeof import("@/lib/security");
let security: Security;

const MINUTE = 60_000;

beforeEach(async () => {
  mockKeychain.clear();
  jest.useFakeTimers({ now: new Date("2026-12-19T12:00:00Z") });
  // `hasPin` caches; a fresh module per test keeps tests apart.
  jest.isolateModules(() => {
    security = require("@/lib/security");
  });
  await security.setPin("1234");
});

afterEach(() => jest.useRealTimers());

const advance = (ms: number) => jest.setSystemTime(Date.now() + ms);

describe("verifyPin", () => {
  it("accepts the right PIN", async () => {
    await expect(security.verifyPin("1234")).resolves.toEqual({ status: "ok" });
  });

  it("stores only a salted hash, never the PIN", () => {
    const stored = [...mockKeychain.values()].join(" ");
    expect(stored).not.toContain("1234");
  });

  it("says wrong for the first four mistakes", async () => {
    for (let i = 0; i < 4; i++) {
      await expect(security.verifyPin("0000")).resolves.toEqual({ status: "wrong" });
    }
  });

  it("locks for 30 s on the fifth mistake, then longer each time", async () => {
    for (let i = 0; i < 4; i++) await security.verifyPin("0000");
    await expect(security.verifyPin("0000")).resolves.toEqual({
      status: "locked",
      retryInMs: 30_000,
    });

    advance(30_000);
    await expect(security.verifyPin("0000")).resolves.toEqual({
      status: "locked",
      retryInMs: MINUTE,
    });
    advance(MINUTE);
    await expect(security.verifyPin("0000")).resolves.toEqual({
      status: "locked",
      retryInMs: 5 * MINUTE,
    });
  });

  it("caps the lockout at one hour", async () => {
    for (let i = 0; i < 20; i++) {
      advance(2 * 60 * MINUTE);
      await security.verifyPin("0000");
    }
    expect(security.lockoutRemaining()).toBe(60 * MINUTE);
  });

  it("refuses even the right PIN while locked", async () => {
    for (let i = 0; i < 5; i++) await security.verifyPin("0000");
    await expect(security.verifyPin("1234")).resolves.toMatchObject({ status: "locked" });
    advance(30_000);
    await expect(security.verifyPin("1234")).resolves.toEqual({ status: "ok" });
  });

  it("resets the count after a right PIN", async () => {
    for (let i = 0; i < 4; i++) await security.verifyPin("0000");
    await security.verifyPin("1234");
    await expect(security.verifyPin("0000")).resolves.toEqual({ status: "wrong" });
  });

  it("keeps the lockout across a restart of the app", async () => {
    for (let i = 0; i < 5; i++) await security.verifyPin("0000");
    jest.isolateModules(() => {
      security = require("@/lib/security");
    });
    expect(security.lockoutRemaining()).toBe(30_000);
  });

  it("stays locked if the clock is moved back", async () => {
    await security.verifyPin("0000");
    advance(-10 * MINUTE);
    expect(security.lockoutRemaining()).toBe(30_000);
  });

  it("treats a damaged attempts record as no attempts", async () => {
    mockKeychain.set("stickere.pin.attempts", "{broken");
    expect(security.lockoutRemaining()).toBe(0);
    await expect(security.verifyPin("1234")).resolves.toEqual({ status: "ok" });
  });

  it("says wrong when the stored PIN is damaged", async () => {
    mockKeychain.set("stickere.pin", "no-separator");
    await expect(security.verifyPin("1234")).resolves.toEqual({ status: "wrong" });
  });
});

describe("describeWait and pinErrorMessage", () => {
  it.each([
    [1, "1 second"],
    [999, "1 second"],
    [30_000, "30 seconds"],
    [59_000, "59 seconds"],
    [60_000, "1 minute"],
    [61_000, "2 minutes"],
    [5 * MINUTE, "5 minutes"],
    [60 * MINUTE, "1 hour"],
    [61 * MINUTE, "2 hours"],
  ])("%d ms reads as %s", (ms, text) => {
    expect(security.describeWait(ms)).toBe(text);
  });

  it("explains a lockout and a wrong PIN", () => {
    expect(security.pinErrorMessage({ status: "locked", retryInMs: 30_000 })).toBe(
      "Too many attempts. Try again in 30 seconds.",
    );
    expect(security.pinErrorMessage({ status: "wrong" })).toBe("Wrong PIN. Try again.");
  });
});
