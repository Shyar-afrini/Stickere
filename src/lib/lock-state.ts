import { useSyncExternalStore } from "react";
import { AppState } from "react-native";

import { getAppLock } from "@/lib/settings";
import { hasPin } from "@/lib/security";
import { systemUIActive } from "@/lib/system-ui";

type Snapshot = {
  appLocked: boolean;
  unlockedPacks: ReadonlySet<number>;
  /** The privacy cover is up: the app is leaving the screen and something private is unlocked. */
  covered: boolean;
};

/**
 * Longest trip to a system screen the app opened itself (photo picker, share sheet, WhatsApp) that keeps it
 * unlocked. Any other trip to the background relocks at once.
 */
const SYSTEM_UI_GRACE_MS = 2 * 60_000;
/** A system screen that closes this close to the app going to the background still counts as the cause. */
const SYSTEM_UI_SETTLE_MS = 1_000;

// Unlocked state lives only in memory: every cold start and every trip to the
// background locks the app and all packs again.
const appLockEnabled = () => getAppLock() && hasPin();

let snapshot: Snapshot = {
  appLocked: appLockEnabled(),
  unlockedPacks: new Set(),
  covered: false,
};
const listeners = new Set<() => void>();

function update(next: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((listener) => listener());
}

const lockAll = () =>
  update({ appLocked: appLockEnabled(), unlockedPacks: new Set() });

/** Something a lock protects is on screen now, so the app switcher must not see it. */
const hasPrivateContent = () =>
  (appLockEnabled() && !snapshot.appLocked) || snapshot.unlockedPacks.size > 0;

// Set when the app left for a system screen it opened; the lock is decided when it comes back.
let deferredSince: number | null = null;

AppState.addEventListener("change", (state) => {
  if (state === "active") {
    if (
      deferredSince !== null &&
      Date.now() - deferredSince > SYSTEM_UI_GRACE_MS
    ) {
      lockAll();
    }
    deferredSince = null;
    if (snapshot.covered) update({ covered: false });
    return;
  }

  const ownSystemUI = systemUIActive(SYSTEM_UI_SETTLE_MS);
  // iOS takes the app switcher snapshot while "inactive": cover private content before it does.
  if (!ownSystemUI && hasPrivateContent() && !snapshot.covered) {
    update({ covered: true });
  }
  if (state === "background") {
    if (ownSystemUI) deferredSince ??= Date.now();
    else lockAll();
  }
});

export const unlockApp = () => update({ appLocked: false });

export const unlockPack = (id: number) =>
  update({ unlockedPacks: new Set(snapshot.unlockedPacks).add(id) });

/** Forgets that a pack was unlocked: it was locked again, its lock was turned off, or it was deleted. */
export function relockPack(id: number) {
  if (!snapshot.unlockedPacks.has(id)) return;
  const next = new Set(snapshot.unlockedPacks);
  next.delete(id);
  update({ unlockedPacks: next });
}

export const useLockState = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
  );
