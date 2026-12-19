import { useRouter } from "expo-router";
import { useState } from "react";

import { ListRow, ListSection, showToast } from "@/components/ui";
import { useCloudBackup } from "@/hooks/use-cloud-backup";
import { getAuthClient } from "@/lib/auth/client";
import { Haptic } from "@/lib/haptics";
import { unregisterFriendNotifications } from "@/lib/push";

/** Signed in: the account's name, a backup button and Sign Out. */
function SignedIn({ name }: { name: string }) {
  const router = useRouter();
  const { latest, busy, backUp } = useCloudBackup();
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    setSigningOut(true);
    await unregisterFriendNotifications();
    const out = await getAuthClient().signOut();
    setSigningOut(false);
    if (out.error) {
      Haptic.error();
      showToast("Couldn’t sign out. Try again.");
      return;
    }
    Haptic.success();
  };

  return (
    <ListSection
      title="Account"
      footer={
        latest
          ? `Last backup ${new Date(latest.createdAt).toLocaleString()}.`
          : "Your stickers stay on this device when you sign out."
      }
    >
      <ListRow
        label={name}
        onPress={() => router.push("/(pages)/(packs)/account")}
      />
      <ListRow
        label="Friends"
        onPress={() => router.push("/(pages)/(packs)/friends")}
      />
      <ListRow
        label="Back Up Now"
        tinted
        loading={busy === "backup"}
        onPress={busy ? undefined : backUp}
      />
      <ListRow
        label="Sign Out"
        tinted
        loading={signingOut}
        onPress={signingOut ? undefined : signOut}
      />
    </ListSection>
  );
}

/** Settings → Account. Only mounted when accounts are on. */
export function AccountSection() {
  const router = useRouter();
  const { data, isPending } = getAuthClient().useSession();

  if (data) return <SignedIn name={data.user.name || "Account"} />;

  return (
    <ListSection
      title="Account"
      footer="Optional. Your stickers stay on this device."
    >
      <ListRow
        label="Sign In"
        tinted
        loading={isPending}
        onPress={() => router.push("/(pages)/(packs)/sign-in")}
      />
    </ListSection>
  );
}
