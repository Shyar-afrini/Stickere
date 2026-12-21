import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useAudioPlayer } from "expo-audio";
import {
  AudioLines,
  Download,
  Ellipsis,
  Flag,
  Link,
  Play,
  Plus,
  Settings2,
  Trash2,
  Wand2,
  PackageX,
  UserRound,
} from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import { RefreshControl, Share, useWindowDimensions } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import { eq } from "drizzle-orm";

import { setLoadingOverlay } from "@/components/loading-overlay";
import { SharedStickerImage } from "@/components/shared-sticker-image";
import { SignedInGate } from "@/components/signed-in-gate";
import {
  Box,
  Button,
  EmptyState,
  HeaderButton,
  Icon,
  Menu,
  Pressable,
  Screen,
  ScrollView,
  Spinner,
  Text,
  showToast,
  type MenuItem,
} from "@/components/ui";
import { Duration, Springs } from "@/constants/motion";
import { Spacing } from "@/constants/theme";
import { db } from "@/db";
import { packs } from "@/db/schema";
import { useAuthCookie } from "@/hooks/use-auth-cookie";
import { useHeaderInset } from "@/hooks/use-header-inset";
import { useRemote } from "@/hooks/use-remote";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { getAuthClient } from "@/lib/auth/client";
import { getAuthUrl } from "@/lib/auth/config";
import { Haptic } from "@/lib/haptics";
import { track } from "@/lib/observe";
import {
  SOCIAL_ERROR_TEXT,
  deleteSharedSticker,
  downloadSticker,
  getSharedPack,
  packLink,
  report,
} from "@/lib/social/client";
import { withFeedback } from "@/lib/social/errors";
import { REPORT_REASONS, stickerSoundPath, type SharedStickerInfo } from "@stickere/shared/social/rules";
import { recordSave } from "@/lib/social/growth-client";
import { saveSharedPack } from "@/lib/social/save";

const COLUMNS = 3;

/** A friend's shared pack (or your own): save it, add to it, remix its stickers, or report it. */
export default function SharedPackScreen() {
  return (
    <SignedInGate reason="Sign in to open packs your friends share with you.">
      <SharedPack />
    </SignedInGate>
  );
}

function SharedPack() {
  const router = useRouter();
  const headerInset = useHeaderInset();
  const tabInset = useTabBarInset();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: session } = getAuthClient().useSession();
  const myId = session?.user.id ?? "";
  const cookie = useAuthCookie();
  const load = useCallback(() => getSharedPack(id ?? ""), [id]);
  const { data: pack, setData, error, loading, refreshing, refresh, reload } = useRemote(load);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selected, setSelected] = useState<SharedStickerInfo | null>(null);
  const player = useAudioPlayer(null);

  // The pack on this phone that this shared pack was made from, when it is yours.
  const localPackId = useMemo(
    () =>
      pack?.isMine
        ? db.select({ id: packs.id }).from(packs).where(eq(packs.sharedId, pack.id)).get()?.id
        : undefined,
    [pack],
  );

  if (loading) {
    return (
      <Screen center>
        <Spinner />
      </Screen>
    );
  }
  if (!pack) {
    const gone = error === SOCIAL_ERROR_TEXT.NOT_FOUND;
    return (
      <Screen>
        <Stack.Screen options={{ title: "" }} />
        {gone ? (
          <EmptyState
            icon={PackageX}
            title="Pack Not Available"
            description="It was removed, or it’s only shared with the owner’s friends. Ask them to add you."
            action={{ label: "Find Friends", onPress: () => router.replace("/(pages)/(packs)/friends") }}
          />
        ) : (
          <Box flex={1} center px="xxxl" gap="md">
            <Text align="center" color="secondaryLabel">
              {error}
            </Text>
            <Button title="Try Again" variant="tinted" onPress={() => void reload()} />
          </Box>
        )}
      </Screen>
    );
  }

  const cell = (width - 2 * Spacing.lg - (COLUMNS - 1) * Spacing.md) / COLUMNS;

  const save = async () => {
    setLoadingOverlay(true);
    const localId = await withFeedback("Couldn’t Save Pack", () => saveSharedPack(pack, myId));
    setLoadingOverlay(false);
    if (localId === undefined) return;
    track("shared_pack_saved", { stickers: pack.stickers.length });
    if (!pack.isMine) void recordSave(pack.id);
    showToast("Saved to Your Packs", "You can add it to WhatsApp from there.");
    router.push({ pathname: "/(pages)/(packs)/[id]", params: { id: localId } });
  };

  const sendLink = async () => {
    Haptic.tap();
    track("pack_link_shared");
    const url = packLink(pack.id);
    await Share.share({ message: `Check out the sticker pack “${pack.name}” on Stickerê: ${url}`, url });
  };

  const remix = async (sticker: SharedStickerInfo) => {
    setLoadingOverlay(true);
    const files = await withFeedback("Couldn’t Open Sticker", () => downloadSticker(pack.id, sticker));
    setLoadingOverlay(false);
    if (!files) return;
    track("sticker_remix_started");
    const creditTo = sticker.remixOf ?? sticker.author;
    const credit =
      creditTo.id === myId ? {} : { remixOfId: sticker.id, creditHandle: creditTo.handle };
    // A GIF skips the drawing canvas, like a new sticker from the photo picker.
    router.push({
      pathname:
        sticker.mimeType === "image/gif" ? "/(pages)/(packs)/new-sticker" : "/(pages)/(packs)/edit-image",
      params: {
        uri: files.imageUri,
        width: sticker.width,
        height: sticker.height,
        mimeType: sticker.mimeType,
        name: sticker.name,
        ...credit,
      },
    });
  };

  const playSound = (sticker: SharedStickerInfo) => {
    if (cookie === null) return;
    Haptic.tap();
    player.replace({ uri: `${getAuthUrl()}${stickerSoundPath(pack.id, sticker.id)}`, headers: { cookie } });
    player.play();
  };

  const remove = async (sticker: SharedStickerInfo) => {
    const done = await withFeedback("Couldn’t Remove Sticker", async () => {
      await deleteSharedSticker(pack.id, sticker.id);
      return true;
    });
    if (done) {
      const stickers = pack.stickers.filter((item) => item.id !== sticker.id);
      setData({ ...pack, stickers, stickerCount: stickers.length });
    }
  };

  const sendReport = (kind: "pack" | "sticker", targetId: string, reason: string) =>
    void withFeedback("Couldn’t Send Report", () => report(kind, targetId, reason)).then(
      (out) => out !== undefined && showToast("Report Sent", "Thanks. We’ll look into it."),
    );

  const reportItems = (kind: "pack" | "sticker", targetId: string): MenuItem[] =>
    REPORT_REASONS.map((reason) => ({ key: reason, label: reason, onPress: () => sendReport(kind, targetId, reason) }));

  const packMenu: MenuItem[] = [
    { key: "save", label: "Save to My Packs", icon: Download, onPress: () => void save() },
    ...(pack.canAdd
      ? [
          {
            key: "add",
            label: "Add a Sticker",
            icon: Plus,
            onPress: () => router.push({ pathname: "/(pages)/(packs)/shared/add", params: { id: pack.id } }),
          },
        ]
      : []),
    ...(pack.isMine || pack.visibility === "public"
      ? [{ key: "link", label: "Send Link", icon: Link, onPress: () => void sendLink() }]
      : []),
    ...(pack.isMine && localPackId !== undefined
      ? [
          {
            key: "manage",
            label: "Sharing Settings",
            icon: Settings2,
            onPress: () =>
              router.push({ pathname: "/(pages)/(packs)/share-pack", params: { packId: localPackId } }),
          },
        ]
      : []),
    ...(!pack.isMine
      ? [
          {
            key: "creator",
            label: `More from @${pack.owner.handle}`,
            icon: UserRound,
            onPress: () =>
              router.push({ pathname: "/(pages)/(packs)/creator/[handle]", params: { handle: pack.owner.handle } }),
          },
        ]
      : []),
    ...(!pack.isMine
      ? [{ key: "report", label: "Report Pack", icon: Flag, destructive: true, items: reportItems("pack", pack.id) }]
      : []),
  ];

  const stickerMenu: MenuItem[] = selected
    ? [
        { key: "remix", label: "Remix", icon: Wand2, onPress: () => void remix(selected) },
        ...(selected.soundDurationMs
          ? [{ key: "sound", label: "Play Sound", icon: Play, onPress: () => playSound(selected) }]
          : []),
        ...(pack.isMine || selected.author.id === myId
          ? [
              {
                key: "remove",
                label: "Remove from Pack",
                icon: Trash2,
                destructive: true,
                confirm: `Remove “${selected.name}” from this shared pack?`,
                onPress: () => void remove(selected),
              },
            ]
          : []),
        ...(selected.author.id !== myId
          ? [
              {
                key: "report",
                label: "Report Sticker",
                icon: Flag,
                destructive: true,
                items: reportItems("sticker", selected.id),
              },
            ]
          : []),
      ]
    : [];

  const credit = (sticker: SharedStickerInfo) => {
    const by = sticker.author.id === myId ? "You" : `@${sticker.author.handle}`;
    return sticker.remixOf ? `${by}, remix of @${sticker.remixOf.handle}` : by;
  };

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: pack.name,
          headerRight: () => (
            <HeaderButton icon={Ellipsis} accessibilityLabel="Pack actions" onPress={() => setMenuOpen((open) => !open)} />
          ),
        }}
      />
      <ScrollView
        contentContainerStyle={{
          paddingTop: headerInset + Spacing.lg,
          paddingBottom: tabInset + Spacing.xl,
          paddingHorizontal: Spacing.lg,
          gap: Spacing.xl,
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} progressViewOffset={headerInset} />}
      >
        <Box gap="xs">
          <Text variant="subheadline" color="secondaryLabel">
            {pack.isMine ? "Shared by you" : `Shared by ${pack.owner.name} (@${pack.owner.handle})`} ·{" "}
            {pack.visibility === "public" ? "Anyone with the link" : "Friends only"}
          </Text>
          {pack.hidden && (
            <Text variant="footnote" color="systemRed">
              Hidden after reports. Only you can see it until it’s reviewed.
            </Text>
          )}
          {pack.canAdd && !pack.isMine && (
            <Text variant="footnote" color="secondaryLabel">
              Your friend lets you add stickers to this pack.
            </Text>
          )}
        </Box>

        <Box row gap="sm">
          <Box flex={1}>
            <Button title="Save to My Packs" icon={Download} variant="tinted" onPress={save} />
          </Box>
          {pack.canAdd && (
            <Box flex={1}>
              <Button
                title="Add a Sticker"
                icon={Plus}
                variant="tinted"
                onPress={() => router.push({ pathname: "/(pages)/(packs)/shared/add", params: { id: pack.id } })}
              />
            </Box>
          )}
        </Box>

        {pack.stickers.length === 0 ? (
          <Text color="secondaryLabel" align="center">
            No stickers in this pack yet.
          </Text>
        ) : (
          <Box row style={{ flexWrap: "wrap", gap: Spacing.md }}>
            {pack.stickers.map((sticker) => (
              <Animated.View
                key={sticker.id}
                entering={FadeIn.duration(Duration.standard)}
                layout={LinearTransition.springify().damping(Springs.gentle.damping).stiffness(Springs.gentle.stiffness)}
                style={{ width: cell }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${sticker.name} by ${credit(sticker)}${sticker.soundDurationMs ? ", has a sound" : ""}`}
                  accessibilityHint="Opens remix, sound and report options"
                  onPress={() => {
                    Haptic.tap();
                    setSelected(sticker);
                  }}
                >
                  <Box gap="xs">
                    <Box bg="secondarySystemGroupedBackground" radius="md" p="sm" aspectRatio={1} center>
                      <SharedStickerImage
                        packId={pack.id}
                        stickerId={sticker.id}
                        style={{ width: cell - 2 * Spacing.sm, height: cell - 2 * Spacing.sm }}
                      />
                      {sticker.soundDurationMs ? (
                        <Box
                          center
                          bg="systemGroupedBackground"
                          radius="full"
                          p="xs"
                          style={{ position: "absolute", right: Spacing.xs, bottom: Spacing.xs }}
                        >
                          <Icon icon={AudioLines} size={14} color="systemBlue" />
                        </Box>
                      ) : null}
                    </Box>
                    <Text variant="caption1" color="secondaryLabel" numberOfLines={1}>
                      {credit(sticker)}
                    </Text>
                  </Box>
                </Pressable>
              </Animated.View>
            ))}
          </Box>
        )}
      </ScrollView>

      <Menu open={menuOpen} title={pack.name} items={packMenu} onClose={() => setMenuOpen(false)} />
      <Menu
        open={selected !== null}
        title={selected?.name ?? ""}
        items={stickerMenu}
        onClose={() => setSelected(null)}
      />
    </Screen>
  );
}

