import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";

import { SignedInGate } from "@/components/signed-in-gate";
import { StickerPicker } from "@/components/sticker-picker";
import { Text, showToast } from "@/components/ui";
import type { Sticker } from "@/db/schema";
import { track } from "@/lib/observe";
import { uploadSticker } from "@/lib/social/client";
import { withFeedback } from "@/lib/social/errors";

/** Picks one of your stickers to add to a friend's shared pack (or your own). Locked packs stay hidden. */
export default function AddToSharedPack() {
  return (
    <SignedInGate reason="Sign in to add stickers to your friends’ packs.">
      <AddSticker />
    </SignedInGate>
  );
}

function AddSticker() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [uploading, setUploading] = useState<number | null>(null);

  const add = async (sticker: Sticker) => {
    if (uploading !== null || !id) return;
    setUploading(sticker.id);
    const out = await withFeedback("Couldn’t Add Sticker", () => uploadSticker(id, sticker));
    setUploading(null);
    if (!out) return;
    track("shared_sticker_added", { remix: Boolean(sticker.remixOfId) });
    showToast("Sticker Added", `Your friends can see it in “${out.pack.name}”.`);
    router.back();
  };

  return (
    <StickerPicker
      verb="Add"
      busyId={uploading}
      onPick={(sticker) => void add(sticker)}
      emptyDescription="Make a sticker first, then come back to add it to this pack."
      header={
        <Text variant="subheadline" color="secondaryLabel">
          Tap a sticker to add it. Remixes keep the credit to whoever made the original.
        </Text>
      }
    />
  );
}
