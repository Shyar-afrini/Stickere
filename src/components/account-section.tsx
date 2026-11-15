import { useRouter } from "expo-router";
import { useAuth } from "@authentik/auth/expo";

import { ListRow, ListSection } from "@/components/ui";

/** Settings → Account. Only mounted when accounts are on (inside the Authentik provider). */
export function AccountSection() {
  const router = useRouter();
  const auth = useAuth();

  if (auth.status === "signed-in") {
    return (
      <ListSection
        title="Account"
        footer={
          auth.offline
            ? "Can’t reach the server. Showing your last known account."
            : undefined
        }
      >
        <ListRow
          label={auth.user?.name || "Account"}
          detail={auth.user?.email ?? undefined}
          onPress={() => router.push("/(pages)/(packs)/account")}
        />
      </ListSection>
    );
  }

  return (
    <ListSection
      title="Account"
      footer="Optional. Your stickers stay on this device."
    >
      <ListRow
        label="Sign In"
        tinted
        loading={auth.status === "loading"}
        onPress={() => router.push("/(pages)/(packs)/sign-in")}
      />
    </ListSection>
  );
}
