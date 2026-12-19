import { Platform } from "react-native";

import {
  installedVersion,
  isInstalled,
  shareToTelegram,
  shareToWhatsApp,
  type StickerApp,
  type StickerInput,
} from "../../modules/sticker-kit";

import type { Pack, Sticker } from "@/db/schema";
import { soundProblem, type SoundProblem } from "@/lib/sound/format";
import { getSoundUri, soundBytes } from "@/lib/sound/sticker-sound";
import { getStickerUri } from "@/lib/sticker-storage";
import { withSystemUI } from "@/lib/system-ui";

// WhatsApp requires 3–30 stickers per pack; Telegram requires at least one.
// Both need at least one emoji per sticker, WhatsApp at most three.
const WHATSAPP_MIN = 3;
const WHATSAPP_MAX = 30;
const FALLBACK_EMOJI = "🙂";

/**
 * The app's store pages, set at build time once it is published (`EXPO_PUBLIC_PLAY_STORE_URL`,
 * `EXPO_PUBLIC_APP_STORE_URL`). WhatsApp shows them on every sticker sent from an exported pack, so people who
 * receive one can get Stickerê. Only https links are passed on.
 */
const storeLink = (value: string | undefined) =>
  value?.trim().startsWith("https://") ? value.trim() : "";
const STORE_LINKS = {
  android: storeLink(process.env.EXPO_PUBLIC_PLAY_STORE_URL),
  ios: storeLink(process.env.EXPO_PUBLIC_APP_STORE_URL),
};

export class ShareError extends Error {}

export { isInstalled };
export type { StickerApp };

function toInputs(stickers: Sticker[], withSounds = false): StickerInput[] {
  return stickers.map((sticker) => ({
    uri: getStickerUri(sticker.path),
    emojis:
      sticker.emojis.length > 0 ? sticker.emojis.slice(0, 3) : [FALLBACK_EMOJI],
    ...(withSounds && sticker.soundPath
      ? { soundUri: getSoundUri(sticker.soundPath) }
      : {}),
  }));
}

/** The first WhatsApp for Android that plays sticker sounds. Older versions add the pack without them. */
const SOUNDS_MIN_ANDROID = [2, 26, 48, 10];

/**
 * True when WhatsApp is known to be too old to play sticker sounds (Android only: iOS can't read another app's
 * version). The pack still works there, just silently.
 */
export async function whatsAppDropsSounds() {
  if (Platform.OS !== "android") return false;
  const version = await installedVersion("whatsapp");
  if (!version) return false;
  const parts = version
    .split(/[^\d]+/)
    .filter(Boolean)
    .map(Number);
  for (let i = 0; i < SOUNDS_MIN_ANDROID.length; i++) {
    const part = parts[i] ?? 0;
    if (part !== SOUNDS_MIN_ANDROID[i]) return part < SOUNDS_MIN_ANDROID[i];
  }
  return false;
}

export type SoundIssue = { sticker: Sticker; problem: SoundProblem };

/**
 * Stickers whose sound breaks one of WhatsApp's rules. One such sound makes WhatsApp reject the whole pack, so
 * the pack screen lists them and offers to export the others. Stickers without a sound never fail.
 */
export function soundIssues(stickers: Sticker[]): SoundIssue[] {
  return stickers.flatMap((sticker) => {
    if (!sticker.soundPath) return [];
    const problem = soundProblem({
      path: sticker.soundPath,
      durationMs: sticker.soundDurationMs,
      bytes: soundBytes(sticker.soundPath),
    });
    return problem ? [{ sticker, problem }] : [];
  });
}

export async function sharePack(
  app: StickerApp,
  pack: Pack,
  stickers: Sticker[],
) {
  if (Platform.OS === "web") {
    throw new ShareError("Sharing sticker packs isn’t supported on the web.");
  }

  const animatedCount = stickers.filter((sticker) => sticker.isAnimated).length;
  const animated = animatedCount > 0;
  if (animated) {
    if (app !== "whatsapp") {
      throw new ShareError(
        "Animated stickers can only be shared to WhatsApp. Remove them to share to Telegram.",
      );
    }
    if (Platform.OS !== "ios") {
      throw new ShareError(
        "Animated stickers can only be shared from iPhone for now.",
      );
    }
    // WhatsApp keeps animated and still stickers in separate packs.
    if (animatedCount < stickers.length) {
      throw new ShareError(
        "WhatsApp packs are either all animated or all still. Move the GIFs to their own pack.",
      );
    }
  }
  const shareable = stickers;

  if (app === "whatsapp") {
    if (shareable.length < WHATSAPP_MIN) {
      throw new ShareError(
        `WhatsApp packs need at least ${WHATSAPP_MIN} stickers.`,
      );
    }
    if (shareable.length > WHATSAPP_MAX) {
      throw new ShareError(
        `WhatsApp packs can have at most ${WHATSAPP_MAX} stickers.`,
      );
    }
    if (soundIssues(shareable).length > 0) {
      throw new ShareError("A sticker’s sound doesn’t meet WhatsApp’s rules.");
    }
    const inputs = toInputs(shareable, true);
    // WhatsApp opens in front of the app; coming back from it must not relock the pack.
    await withSystemUI(() =>
      shareToWhatsApp({
        identifier: `pack-${pack.id}`,
        name: pack.name,
        publisher: pack.author ?? "Stickerê",
        trayUri: inputs[0].uri,
        stickers: inputs,
        animated,
        androidPlayStoreLink: STORE_LINKS.android,
        iosAppStoreLink: STORE_LINKS.ios,
      }),
    );
    return;
  }

  if (shareable.length === 0) {
    throw new ShareError("Add at least one sticker first.");
  }
  await withSystemUI(() => shareToTelegram({ stickers: toInputs(shareable) }));
}
