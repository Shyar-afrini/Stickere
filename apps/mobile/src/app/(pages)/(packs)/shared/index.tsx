import { Stack, useRouter } from "expo-router";
import { Compass, Users } from "lucide-react-native";
import { RefreshControl } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { SharedPackRow } from "@/components/shared-pack-row";
import { SignedInGate } from "@/components/signed-in-gate";
import { Box, Button, EmptyState, HeaderButton, Screen, ScrollView, Spinner, Text } from "@/components/ui";
import { Duration, Stagger } from "@/constants/motion";
import { Spacing } from "@/constants/theme";
import { useHeaderInset } from "@/hooks/use-header-inset";
import { useRemote } from "@/hooks/use-remote";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { listSharedPacks } from "@/lib/social/client";
import type { SharedPackSummary } from "@stickere/shared/social/rules";

/** Packs friends shared, then the ones you shared. Discover (public packs) is one tap away in the header. */
export default function SharedPacksScreen() {
  const router = useRouter();
  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <HeaderButton
              icon={Compass}
              accessibilityLabel="Discover"
              onPress={() => router.push("/(pages)/(packs)/discover")}
            />
          ),
        }}
      />
      <SignedInGate reason="Sign in to see the packs your friends share with you.">
        <SharedPacks />
      </SignedInGate>
    </>
  );
}

function SharedPacks() {
  const router = useRouter();
  const headerInset = useHeaderInset();
  const tabInset = useTabBarInset();
  const { data, error, loading, refreshing, refresh, reload } = useRemote(listSharedPacks);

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
          icon={Users}
          title="No Shared Packs Yet"
          description="When friends share a pack with you, it shows up here. Share one of yours from its menu."
          action={{ label: "Find Friends", onPress: () => router.push("/(pages)/(packs)/friends") }}
        />
      </Screen>
    );
  }

  const fromFriends = data.filter((pack) => !pack.isMine);
  const mine = data.filter((pack) => pack.isMine);

  return (
    <Screen>
      <ScrollView
        gap="xl"
        contentContainerStyle={{
          paddingTop: headerInset + Spacing.lg,
          paddingBottom: tabInset + Spacing.xl,
          paddingHorizontal: Spacing.lg,
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} progressViewOffset={headerInset} />}
      >
        {fromFriends.length > 0 && <Group title="From Friends" packs={fromFriends} />}
        {mine.length > 0 && <Group title="Shared by You" packs={mine} offset={fromFriends.length} />}
      </ScrollView>
    </Screen>
  );
}

function Group({ title, packs, offset = 0 }: { title: string; packs: SharedPackSummary[]; offset?: number }) {
  return (
    <Box gap="sm">
      <Text variant="footnote" color="secondaryLabel" style={{ marginHorizontal: Spacing.lg }}>
        {title.toUpperCase()}
      </Text>
      {packs.map((pack, index) => (
        <Animated.View
          key={pack.id}
          entering={FadeInDown.duration(Duration.slow).delay(Math.min(index + offset, 6) * (Stagger / 3))}
        >
          <SharedPackRow pack={pack} />
        </Animated.View>
      ))}
    </Box>
  );
}
