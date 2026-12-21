import { useRouter } from "expo-router";
import { Users } from "lucide-react-native";
import type { ReactNode } from "react";

import { EmptyState, Screen } from "@/components/ui";
import { getAuthClient } from "@/lib/auth/client";
import { ACCOUNTS_ENABLED } from "@/lib/auth/config";

/** Friends features need an account: shows a sign-in prompt instead of `children` until there is one. */
export function SignedInGate({ children, reason }: { children: ReactNode; reason: string }) {
  if (!ACCOUNTS_ENABLED) {
    return (
      <Screen>
        <EmptyState icon={Users} title="Friends Aren’t Available" description="This version of Stickerê has no accounts." />
      </Screen>
    );
  }
  return <Gate reason={reason}>{children}</Gate>;
}

function Gate({ children, reason }: { children: ReactNode; reason: string }) {
  const router = useRouter();
  const { data, isPending } = getAuthClient().useSession();
  if (data) return children;
  return (
    <Screen>
      <EmptyState
        icon={Users}
        title="Sign In to Share"
        description={reason}
        action={{
          label: "Sign In",
          loading: isPending,
          onPress: () => router.push("/(pages)/(packs)/sign-in"),
        }}
      />
    </Screen>
  );
}
