import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef } from "react";

import { SignedInGate } from "@/components/signed-in-gate";
import { Screen, Spinner, Text, showToast } from "@/components/ui";
import { track } from "@/lib/observe";
import { addFriend } from "@/lib/social/client";
import { withFeedback } from "@/lib/social/errors";

/** Opened by an invite link (`stickere://friend/<code>`): adds the inviter as a friend, then shows the friends list. */
export default function AcceptInvite() {
  return (
    <SignedInGate reason="Sign in to accept your friend’s invite.">
      <Accept />
    </SignedInGate>
  );
}

function Accept() {
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code: string }>();
  const started = useRef(false);

  useEffect(() => {
    // Once, even if the screen renders again while the request is out.
    if (started.current) return;
    started.current = true;
    void withFeedback("Couldn’t Accept Invite", () => addFriend({ code: code ?? "" })).then((status) => {
      if (status === "friends") {
        track("friend_added", { via: "invite" });
        showToast("You’re Friends Now", "Share a pack with them to get started.");
      }
      router.replace("/(pages)/(packs)/friends");
    });
  }, [code, router]);

  return (
    <Screen center gap="md">
      <Spinner />
      <Text color="secondaryLabel">Accepting invite…</Text>
    </Screen>
  );
}
