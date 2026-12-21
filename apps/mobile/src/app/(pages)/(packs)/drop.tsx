import { useRouter } from "expo-router";
import { useState } from "react";

import { SignedInGate } from "@/components/signed-in-gate";
import { StickerPicker } from "@/components/sticker-picker";
import { Text, showToast } from "@/components/ui";
import type { Sticker } from "@/db/schema";
import { Haptic } from "@/lib/haptics";
import { track } from "@/lib/observe";
import { currentPosition } from "@/lib/social/drops";
import { withFeedback } from "@/lib/social/errors";
import { DROP_COLLECT_RADIUS_M, DROP_LIFETIME_DAYS } from "@stickere/shared/social/growth";
import { leaveDrop } from "@/lib/social/growth-client";

/** Picks a sticker to leave where you are now, for friends to find there. */
export default function LeaveDrop() {
  return (
    <SignedInGate reason="Sign in to leave stickers on the map for your friends.">
      <Leave />
    </SignedInGate>
  );
}

function Leave() {
  const router = useRouter();
  const [sending, setSending] = useState<number | null>(null);

  const leave = async (sticker: Sticker) => {
    if (sending !== null) return;
    setSending(sticker.id);
    const position = await currentPosition().catch(() => null);
    if (!position) {
      setSending(null);
      showToast("Location Is Off", "Allow location access in Settings to leave stickers on the map.");
      return;
    }
    const drop = await withFeedback("Couldn’t Leave Sticker", () => leaveDrop(sticker, position));
    setSending(null);
    if (!drop) return;
    Haptic.success();
    track("drop_left");
    showToast("Sticker Left Here", "Your friends can see it on their map and collect it when they come by.");
    router.back();
  };

  return (
    <StickerPicker
      verb="Leave"
      busyId={sending}
      onPick={(sticker) => void leave(sticker)}
      emptyDescription="Make a sticker first, then come back to leave it here."
      header={
        <Text variant="subheadline" color="secondaryLabel">
          Tap a sticker to leave it where you are. Only your friends see it, and they collect it by coming within{" "}
          {DROP_COLLECT_RADIUS_M} m. It stays for {DROP_LIFETIME_DAYS} days.
        </Text>
      }
    />
  );
}
