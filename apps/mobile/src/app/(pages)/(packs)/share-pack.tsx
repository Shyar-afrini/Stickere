import { Stack, useLocalSearchParams } from "expo-router";
import { PackageX } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Share } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { SignedInGate } from "@/components/signed-in-gate";
import {
  Box,
  Button,
  EmptyState,
  ListRow,
  ListSection,
  Screen,
  ScrollView,
  Spinner,
  Text,
  Toggle,
  showToast,
} from "@/components/ui";
import { Duration } from "@/constants/motion";
import { Spacing } from "@/constants/theme";
import { useHeaderInset } from "@/hooks/use-header-inset";
import { usePack } from "@/hooks/use-packs";
import { useRemote } from "@/hooks/use-remote";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { Haptic } from "@/lib/haptics";
import { track } from "@/lib/observe";
import { getSharedPack, packLink, publishPack, unpublishPack } from "@/lib/social/client";
import { withFeedback } from "@/lib/social/errors";
import { MAX_SHARED_STICKERS } from "@stickere/shared/social/rules";

/** Shares a pack with friends (and, if the owner wants, anyone with the link), or updates or stops sharing it. */
export default function SharePackScreen() {
  return (
    <SignedInGate reason="Sign in to share your packs with friends.">
      <SharePack />
    </SignedInGate>
  );
}

function SharePack() {
  const headerInset = useHeaderInset();
  const tabInset = useTabBarInset();
  const { packId } = useLocalSearchParams<{ packId: string }>();
  const { pack, stickers, isLoading } = usePack(Number(packId));
  const sharedId = pack?.sharedId ?? null;
  // Wrapped, so "not shared" (null) is a loaded answer and not "still loading".
  const loadShared = useCallback(
    async () => ({ pack: sharedId ? await getSharedPack(sharedId).catch(() => null) : null }),
    [sharedId],
  );
  const shared = useRemote(loadShared);
  const [friendsCanAdd, setFriendsCanAdd] = useState<boolean | null>(null);
  const [isPublic, setIsPublic] = useState<boolean | null>(null);
  const [listed, setListed] = useState<boolean | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [stopping, setStopping] = useState(false);

  if (isLoading || shared.loading) {
    return (
      <Screen center>
        <Spinner />
      </Screen>
    );
  }
  if (!pack) {
    return (
      <Screen>
        <EmptyState icon={PackageX} title="Pack Not Found" description="This pack was deleted or doesn’t exist." />
      </Screen>
    );
  }

  const current = shared.data?.pack ?? null;
  // The switches start from the shared copy's settings; friends only and closed to additions for a new share.
  const canAdd = friendsCanAdd ?? current?.friendsCanAdd ?? false;
  const publicLink = isPublic ?? current?.visibility === "public";
  // Discover is only for public packs; turning the link off takes it out.
  const inDiscover = publicLink && (listed ?? current?.listed ?? false);
  const tooMany = stickers.length > MAX_SHARED_STICKERS;
  const isShared = Boolean(sharedId && current);

  const publish = async () => {
    Haptic.tap();
    setProgress({ done: 0, total: stickers.length });
    const out = await withFeedback("Couldn’t Share Pack", () =>
      publishPack(
        pack,
        stickers,
        { visibility: publicLink ? "public" : "friends", friendsCanAdd: canAdd, listed: inDiscover },
        (done, total) => setProgress({ done, total }),
      ),
    );
    setProgress(null);
    if (!out) return;
    shared.setData({ pack: out });
    track("pack_shared", {
      stickers: out.stickerCount,
      visibility: out.visibility,
      friendsCanAdd: out.friendsCanAdd,
      listed: out.listed,
    });
    showToast(isShared ? "Shared Pack Updated" : "Shared with Friends", "Send them the link so they can open it.");
  };

  const sendLink = async () => {
    if (!sharedId) return;
    Haptic.tap();
    track("pack_link_shared");
    const url = packLink(sharedId);
    await Share.share({ message: `Check out my sticker pack “${pack.name}” on Stickerê: ${url}`, url });
  };

  const stop = async () => {
    setStopping(true);
    const done = await withFeedback("Couldn’t Stop Sharing", async () => {
      await unpublishPack(pack);
      return true;
    });
    setStopping(false);
    if (done) {
      shared.setData({ pack: null });
      showToast("Stopped Sharing", "Friends can no longer open this pack. Copies they saved stay on their phones.");
    }
  };

  const busy = progress !== null;

  return (
    <Screen>
      <Stack.Screen options={{ title: pack.name }} />
      <ScrollView
        gap="xl"
        py="lg"
        contentContainerStyle={{ paddingTop: headerInset + Spacing.sm, paddingBottom: tabInset + Spacing.xl }}
      >
        <Box px="xxxl" gap="xs">
          <Text variant="title3" weight="bold">
            {isShared ? "Shared with Friends" : "Share with Friends"}
          </Text>
          <Text variant="subheadline" color="secondaryLabel">
            Friends can open this pack in Stickerê, save it, add it to WhatsApp, and remix its stickers with credit to you.
          </Text>
        </Box>

        <ListSection
          footer={
            inDiscover
              ? "Anyone can find this pack in Discover once your creator page is public (Friends › Public Creator Page)."
              : publicLink
                ? "Anyone with the link can see this pack. Only your friends can add stickers."
                : "Only your friends can see this pack."
          }
        >
          <ListRow
            label="Friends Can Add Stickers"
            trailing={<Toggle value={canAdd} onValueChange={setFriendsCanAdd} disabled={busy} />}
          />
          <ListRow
            label="Anyone with the Link"
            trailing={<Toggle value={publicLink} onValueChange={setIsPublic} disabled={busy} />}
          />
          {publicLink && (
            <ListRow
              label="Show in Discover"
              trailing={<Toggle value={inDiscover} onValueChange={setListed} disabled={busy} />}
            />
          )}
        </ListSection>

        {pack.isLocked ? (
          <Text variant="footnote" color="secondaryLabel" style={{ marginHorizontal: Spacing.xxxl }}>
            Locked packs stay private. Unlock this pack in Settings to share it.
          </Text>
        ) : tooMany ? (
          <Text variant="footnote" color="secondaryLabel" style={{ marginHorizontal: Spacing.xxxl }}>
            A shared pack can have up to {MAX_SHARED_STICKERS} stickers, like in WhatsApp. This one has {stickers.length}.
          </Text>
        ) : null}

        <Box px="lg" gap="sm">
          <Button
            title={
              progress
                ? `Sharing ${Math.min(progress.done + 1, Math.max(progress.total, 1))} of ${Math.max(progress.total, 1)}…`
                : isShared
                  ? "Update Shared Pack"
                  : "Share Pack"
            }
            loading={busy}
            disabled={pack.isLocked || tooMany || stickers.length === 0}
            onPress={publish}
          />
          {isShared && (
            <Animated.View entering={FadeIn.duration(Duration.standard)} style={{ gap: Spacing.sm }}>
              <Button title="Send Link" variant="tinted" disabled={busy} onPress={sendLink} />
              <Button title="Stop Sharing" variant="destructive" loading={stopping} disabled={busy} onPress={stop} />
            </Animated.View>
          )}
        </Box>
      </ScrollView>
    </Screen>
  );
}
