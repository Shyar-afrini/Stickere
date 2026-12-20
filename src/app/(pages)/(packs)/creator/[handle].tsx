import { Stack, useLocalSearchParams } from "expo-router";
import { Share as ShareIcon, UserX } from "lucide-react-native";
import { useCallback } from "react";
import { RefreshControl, Share } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { SharedPackRow } from "@/components/shared-pack-row";
import { SignedInGate } from "@/components/signed-in-gate";
import { Box, Button, EmptyState, Screen, ScrollView, Spinner, Text } from "@/components/ui";
import { Duration, Stagger } from "@/constants/motion";
import { Spacing } from "@/constants/theme";
import { useHeaderInset } from "@/hooks/use-header-inset";
import { useRemote } from "@/hooks/use-remote";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { Haptic } from "@/lib/haptics";
import { track } from "@/lib/observe";
import { SOCIAL_ERROR_TEXT } from "@/lib/social/client";
import { creatorLink, getCreator } from "@/lib/social/growth-client";

/** A creator page: name, @handle, bio and the packs you may open. Public profiles only, or friends. */
export default function CreatorScreen() {
  return (
    <SignedInGate reason="Sign in to see creators’ pages.">
      <Creator />
    </SignedInGate>
  );
}

function Creator() {
  const headerInset = useHeaderInset();
  const tabInset = useTabBarInset();
  const { handle = "" } = useLocalSearchParams<{ handle: string }>();
  const load = useCallback(() => getCreator(handle), [handle]);
  const { data, error, loading, refreshing, refresh, reload } = useRemote(load);

  if (loading) {
    return (
      <Screen center>
        <Spinner />
      </Screen>
    );
  }
  if (!data) {
    if (error === SOCIAL_ERROR_TEXT.NOT_FOUND) {
      return (
        <Screen>
          <EmptyState
            icon={UserX}
            title="Page Not Available"
            description="This creator’s page is private, or the name changed."
          />
        </Screen>
      );
    }
    return (
      <Screen center px="xxxl" gap="md">
        <Text align="center" color="secondaryLabel">
          {error}
        </Text>
        <Button title="Try Again" variant="tinted" onPress={() => void reload()} />
      </Screen>
    );
  }

  const { creator, packs } = data;
  const share = async () => {
    Haptic.tap();
    track("creator_link_shared");
    const url = creatorLink(creator.person.handle);
    await Share.share({ message: `Check out @${creator.person.handle}’s stickers on Stickerê: ${url}`, url });
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: `@${creator.person.handle}` }} />
      <ScrollView
        gap="xl"
        contentContainerStyle={{
          paddingTop: headerInset + Spacing.lg,
          paddingBottom: tabInset + Spacing.xl,
          paddingHorizontal: Spacing.lg,
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} progressViewOffset={headerInset} />}
      >
        <Box align="center" gap="sm" px="xl">
          <Box center bg="systemBlue" radius="full" style={{ width: 72, height: 72 }}>
            <Text variant="title1" weight="bold" color="onTint">
              {creator.person.name.slice(0, 1).toUpperCase()}
            </Text>
          </Box>
          <Text variant="title2" weight="bold" align="center">
            {creator.person.name}
          </Text>
          <Text variant="subheadline" color="secondaryLabel">
            @{creator.person.handle}
          </Text>
          {creator.bio ? (
            <Text variant="body" align="center">
              {creator.bio}
            </Text>
          ) : null}
          {creator.isPublic && (
            <Button title="Share Page" variant="tinted" icon={ShareIcon} onPress={share} />
          )}
        </Box>

        <Box gap="sm">
          <Text variant="footnote" color="secondaryLabel" style={{ marginHorizontal: Spacing.lg }}>
            PACKS
          </Text>
          {packs.length === 0 ? (
            <Box bg="secondarySystemGroupedBackground" radius="lg" p="lg">
              <Text align="center" color="secondaryLabel">
                {creator.isMe ? "Share a pack to show it here." : "No packs to show yet."}
              </Text>
            </Box>
          ) : (
            packs.map((pack, index) => (
              <Animated.View
                key={pack.id}
                entering={FadeInDown.duration(Duration.slow).delay(Math.min(index, 6) * (Stagger / 3))}
              >
                <SharedPackRow pack={pack} />
              </Animated.View>
            ))
          )}
        </Box>
      </ScrollView>
    </Screen>
  );
}
