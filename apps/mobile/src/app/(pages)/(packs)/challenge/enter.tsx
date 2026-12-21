import { useRouter } from "expo-router";
import { useState } from "react";

import { SignedInGate } from "@/components/signed-in-gate";
import { StickerPicker } from "@/components/sticker-picker";
import { ListRow, ListSection, Text, Toggle, showToast } from "@/components/ui";
import type { Sticker } from "@/db/schema";
import { Haptic } from "@/lib/haptics";
import { track } from "@/lib/observe";
import { withFeedback } from "@/lib/social/errors";
import { themeFor, weekKey } from "@stickere/shared/social/growth";
import { enterChallenge } from "@/lib/social/growth-client";

/** Picks the sticker to enter in this week's challenge. Friends see it; everyone only when switched on. */
export default function EnterChallenge() {
  return (
    <SignedInGate reason="Sign in to enter the weekly challenge.">
      <Enter />
    </SignedInGate>
  );
}

function Enter() {
  const router = useRouter();
  const [everyone, setEveryone] = useState(false);
  const [sending, setSending] = useState<number | null>(null);
  const [theme] = useState(() => themeFor(weekKey(new Date())));

  const enter = async (sticker: Sticker) => {
    if (sending !== null) return;
    setSending(sticker.id);
    const out = await withFeedback("Couldn’t Enter", () => enterChallenge(sticker, everyone ? "public" : "friends"));
    setSending(null);
    if (!out) return;
    Haptic.success();
    track("challenge_entered", { visibility: out.entry.visibility, replaced: out.replaced });
    showToast(out.replaced ? "Entry Replaced" : "You’re In!", "Friends can vote until the week ends.");
    router.back();
  };

  return (
    <StickerPicker
      verb="Enter"
      busyId={sending}
      onPick={(sticker) => void enter(sticker)}
      emptyDescription={`Make a sticker for “${theme.title}”, then come back to enter it.`}
      header={
        <>
          <Text variant="subheadline" color="secondaryLabel">
            {theme.title}: {theme.hint} Tap a sticker to enter it. Entering again replaces your entry.
          </Text>
          <ListSection
            footer={
              everyone
                ? "Anyone using Stickerê can see and vote for this entry."
                : "Only your friends can see and vote for this entry."
            }
          >
            <ListRow
              label="Show to Everyone"
              trailing={<Toggle value={everyone} onValueChange={setEveryone} disabled={sending !== null} />}
            />
          </ListSection>
        </>
      }
    />
  );
}
