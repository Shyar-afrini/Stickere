import { requireOptionalNativeModule } from "expo";
import type { ComponentType } from "react";
import { Platform } from "react-native";

/**
 * Product analytics and error reporting, through Expo Observe (the Observe tab of the Expo project). Release builds
 * send automatically; debug builds keep everything on the device. Nothing here may carry personal data: no names,
 * captions, places, emails or file paths, only counts and fixed labels.
 *
 * A build made before `expo-observe` was added has no native side for it, and importing the library there would
 * crash at start. So it is loaded only when its native modules are present, and everything below is a no-op
 * otherwise. Per-screen timings (the expo-router integration) are left off: route params can carry a sticker's
 * name, its place or a file path.
 */
const available =
  Platform.OS === "web" ||
  (requireOptionalNativeModule("ExpoObserve") !== null &&
    requireOptionalNativeModule("ExpoAppMetrics") !== null);

const lib: typeof import("expo-observe") | null = available
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("expo-observe")
  : null;

/** The events Stickerê records, and the attributes each one may carry. */
type Events = {
  pack_created: Record<string, never>;
  sticker_created: { animated: boolean; edited: boolean; sound: boolean };
  pack_exported: { app: "whatsapp" | "telegram"; stickers: number };
  pack_export_failed: { app: "whatsapp" | "telegram" };
  card_shared: { style: string };
  signed_in: { method: "sign_in" | "sign_up" };
  backup_uploaded: { stickers: number };
  backup_restored: { stickers: number };
  friend_invite_shared: Record<string, never>;
  friend_request_sent: Record<string, never>;
  friend_added: { via: "invite" | "request" };
  pack_shared: { stickers: number; visibility: "friends" | "public"; friendsCanAdd: boolean; listed: boolean };
  pack_link_shared: Record<string, never>;
  shared_pack_saved: { stickers: number };
  shared_sticker_added: { remix: boolean };
  sticker_remix_started: Record<string, never>;
  daily_prompt_started: Record<string, never>;
  challenge_entered: { visibility: "friends" | "public"; replaced: boolean };
  challenge_voted: { voted: boolean };
  creator_page_public: { isPublic: boolean };
  creator_link_shared: Record<string, never>;
  discover_opened: Record<string, never>;
  drop_left: Record<string, never>;
  drop_collected: Record<string, never>;
  rewind_shared: Record<string, never>;
};

export function track<E extends keyof Events>(
  name: E,
  ...[attributes]: Events[E] extends Record<string, never> ? [] : [Events[E]]
) {
  try {
    lib?.Observe.logEvent(name, attributes ? { attributes } : undefined);
  } catch {
    // Analytics must never break the app.
  }
}

/** Reports an error the app caught and recovered from, so it still shows up in the Errors page. */
export function reportError(error: unknown) {
  try {
    lib?.Observe.reportError(error);
  } catch {
    // Same as above.
  }
}

/** Wraps the root layout so Observe measures time to first render and records unhandled errors. */
export const withObserveRoot = (Component: ComponentType) =>
  lib ? lib.ObserveRoot.wrap(Component) : Component;

const noop = () => {};

/** `markInteractive` for the root layout: call it once the app is ready to use. */
export const useMarkInteractive: () => () => void = lib
  ? () => lib.useObserve().markInteractive
  : () => noop;
