/**
 * Tracks system screens the app opened itself: the photo picker, a share sheet, WhatsApp or Telegram, the
 * biometric prompt. Android (and iOS for app switches) reports those as the app going to the background, which
 * would otherwise relock the app in the middle of the flow. `lock-state` reads this to decide.
 */
let open = 0;
let lastClosedAt = 0;

/** Runs `task` while a system screen it opens is in front; app lock leaves the app unlocked meanwhile. */
export async function withSystemUI<T>(task: () => Promise<T>): Promise<T> {
  open += 1;
  try {
    return await task();
  } finally {
    open -= 1;
    lastClosedAt = Date.now();
  }
}

/** True while a system screen the app opened is up, or it closed less than `withinMs` ago. */
export const systemUIActive = (withinMs = 0) =>
  open > 0 || Date.now() - lastClosedAt <= withinMs;
