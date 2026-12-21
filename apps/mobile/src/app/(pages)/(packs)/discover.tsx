import { useRouter } from "expo-router";
import { Compass } from "lucide-react-native";
import { useEffect } from "react";
import { RefreshControl } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { SharedPackRow } from "@/components/shared-pack-row";
import { SignedInGate } from "@/components/signed-in-gate";
import { Button, EmptyState, Screen, ScrollView, Spinner, Text } from "@/components/ui";
import { Duration, Stagger } from "@/constants/motion";
import { Spacing } from "@/constants/theme";
import { useHeaderInset } from "@/hooks/use-header-inset";
import { useRemote } from "@/hooks/use-remote";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { track } from "@/lib/observe";
import { listDiscover } from "@/lib/social/growth-client";

/** Public packs their creators chose to show, the most saved first. */
export default function DiscoverScreen() {
  return (
    <SignedInGate reason="Sign in to discover sticker packs from creators.">
      <Discover />
    </SignedInGate>
  );
}

function Discover() {
  const router = useRouter();
  const headerInset = useHeaderInset();
  const tabInset = useTabBarInset();
  const { data, error, loading, refreshing, refresh, reload } = useRemote(listDiscover);

  useEffect(() => {
    track("discover_opened");
  }, []);

  if (loading) {
    return (
      <Screen center>
        <Spinner />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen center px="xxxl" gap="md">
        <Text align="center" color="secondaryLabel">
          {error}
        </Text>
        <Button title="Try Again" variant="tinted" onPress={() => void reload()} />
      </Screen>
    );
  }
  if (data.length === 0) {
    return (
      <Screen>
        <EmptyState
          icon={Compass}
          title="Nothing to Discover Yet"
          description="Creators can show their public packs here. Make your page public in Friends, then turn on Show in Discover when you share a pack."
          action={{ label: "Open Friends", onPress: () => router.push("/(pages)/(packs)/friends") }}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView
        gap="sm"
        contentContainerStyle={{
          paddingTop: headerInset + Spacing.lg,
          paddingBottom: tabInset + Spacing.xl,
          paddingHorizontal: Spacing.lg,
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} progressViewOffset={headerInset} />}
      >
        <Text variant="footnote" color="secondaryLabel" style={{ marginHorizontal: Spacing.lg }}>
          MOST SAVED
        </Text>
        {data.map((pack, index) => (
          <Animated.View
            key={pack.id}
            entering={FadeInDown.duration(Duration.slow).delay(Math.min(index, 6) * (Stagger / 3))}
          >
            <SharedPackRow pack={pack} />
          </Animated.View>
        ))}
      </ScrollView>
    </Screen>
  );
}
