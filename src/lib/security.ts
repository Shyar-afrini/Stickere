import * as Crypto from "expo-crypto";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";

import { withSystemUI } from "@/lib/system-ui";

// The PIN is never stored itself: only a salted SHA-256 hash, in the keychain.
const PIN_KEY = "stickere.pin";
// Wrong attempts and the lockout survive a force-quit, so the PIN can't be guessed by restarting the app.
const ATTEMPTS_KEY = "stickere.pin.attempts";
export const PIN_LENGTH = 4;

/** Wrong PINs allowed before the first lockout; every wrong PIN after that locks again, for longer. */
const FREE_ATTEMPTS = 5;
const LOCKOUT_STEPS_MS = [30_000, 60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000];

type Attempts = { failures: number; lockedUntil: number; lastAttemptAt: number };

const NO_ATTEMPTS: Attempts = { failures: 0, lockedUntil: 0, lastAttemptAt: 0 };

function readAttempts(): Attempts {
  const raw = SecureStore.getItem(ATTEMPTS_KEY);
  if (!raw) return NO_ATTEMPTS;
  try {
    const value = JSON.parse(raw) as Partial<Attempts>;
    return {
      failures: Number(value.failures) || 0,
      lockedUntil: Number(value.lockedUntil) || 0,
      lastAttemptAt: Number(value.lastAttemptAt) || 0,
    };
  } catch {
    return NO_ATTEMPTS;
  }
}

const writeAttempts = (attempts: Attempts) =>
  SecureStore.setItemAsync(ATTEMPTS_KEY, JSON.stringify(attempts));

/** Read from the keychain once, then kept in memory; `setPin` keeps it up to date. */
let pinSet: boolean | null = null;

export function hasPin() {
  pinSet ??= SecureStore.getItem(PIN_KEY) !== null;
  return pinSet;
}

const hash = (salt: string, pin: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, salt + pin);

/** Compares two hex digests in time that doesn't depend on where they differ. */
function sameDigest(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function setPin(pin: string) {
  const salt = Crypto.randomUUID();
  await SecureStore.setItemAsync(PIN_KEY, `${salt}:${await hash(salt, pin)}`);
  await writeAttempts(NO_ATTEMPTS);
  pinSet = true;
}

/** Milliseconds until another PIN may be tried; 0 when it may be tried now. */
export function lockoutRemaining(now = Date.now()) {
  const { lockedUntil, lastAttemptAt } = readAttempts();
  // The clock was moved back past the last attempt: stay locked rather than trust it.
  if (now < lastAttemptAt) return LOCKOUT_STEPS_MS[0];
  return Math.max(0, lockedUntil - now);
}

/** "30 seconds", "5 minutes", "1 hour": how long the PIN pad stays locked. */
export function describeWait(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  if (seconds < 60) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.ceil(minutes / 60);
  return `${hours} hour${hours === 1 ? "" : "s"}`;
}

export type PinResult =
  | { status: "ok" }
  | { status: "wrong" }
  | { status: "locked"; retryInMs: number };

/** Checks a PIN. After repeated mistakes it refuses attempts for longer and longer, even across restarts. */
export async function verifyPin(pin: string): Promise<PinResult> {
  const now = Date.now();
  const waiting = lockoutRemaining(now);
  if (waiting > 0) return { status: "locked", retryInMs: waiting };

  const stored = SecureStore.getItem(PIN_KEY);
  const separator = stored?.indexOf(":") ?? -1;
  if (!stored || separator <= 0) return { status: "wrong" };
  const salt = stored.slice(0, separator);
  const expected = stored.slice(separator + 1);

  const attempts = readAttempts();
  if (sameDigest(await hash(salt, pin), expected)) {
    if (attempts.failures > 0) await writeAttempts(NO_ATTEMPTS);
    return { status: "ok" };
  }

  const failures = attempts.failures + 1;
  const step = failures - FREE_ATTEMPTS;
  const lockMs =
    step < 0
      ? 0
      : LOCKOUT_STEPS_MS[Math.min(step, LOCKOUT_STEPS_MS.length - 1)];
  await writeAttempts({
    failures,
    lockedUntil: lockMs > 0 ? now + lockMs : 0,
    lastAttemptAt: now,
  });
  return lockMs > 0 ? { status: "locked", retryInMs: lockMs } : { status: "wrong" };
}

/** The message the PIN pad shows for a failed attempt. */
export const pinErrorMessage = (result: Exclude<PinResult, { status: "ok" }>) =>
  result.status === "locked"
    ? `Too many attempts. Try again in ${describeWait(result.retryInMs)}.`
    : "Wrong PIN. Try again.";

export async function biometricsAvailable() {
  return (
    (await LocalAuthentication.hasHardwareAsync()) &&
    (await LocalAuthentication.isEnrolledAsync())
  );
}

/** Face ID / fingerprint prompt only: the PIN is the fallback, not the device passcode. */
export async function biometricUnlock(
  reason: string,
): Promise<"ok" | "cancelled" | "failed"> {
  // The system prompt sends the app to the background on some Android devices; that must not relock it.
  const result = await withSystemUI(() =>
    LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      cancelLabel: "Use PIN",
      disableDeviceFallback: true,
    }),
  );
  if (result.success) return "ok";
  return ["user_cancel", "system_cancel", "app_cancel", "user_fallback"].includes(
    result.error,
  )
    ? "cancelled"
    : "failed";
}

export const authenticateWithBiometrics = async (reason: string) =>
  (await biometricUnlock(reason)) === "ok";
