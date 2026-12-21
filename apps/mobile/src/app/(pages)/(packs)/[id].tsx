import {
  Ellipsis,
  PackageX,
  Pencil,
  Share,
  Smile,
  Trash2,
  Users,
} from "lucide-react-native";
import { useState } from "react";
import { Alert } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";

import { setLoadingOverlay } from "@/components/loading-overlay";
import { LockScreen } from "@/components/lock-screen";
import { StickerMasonry } from "@/components/sticker-masonry";
import {
  EmptyState,
  HeaderButton,
  Menu,
  Screen,
  showToast,
  type MenuItem,
} from "@/components/ui";
import { deletePack, reorderStickers } from "@/db/mutations";
import { useReorder } from "@/hooks/use-reorder";
import { usePack } from "@/hooks/use-packs";
import { relockPack, unlockPack, useLockState } from "@/lib/lock-state";
import { startNewSticker } from "@/lib/add-sticker";
import { SOUND_PROBLEM_TEXT } from "@stickere/shared/sound/format";
import {
  ShareError,
  sharePack,
  soundIssues,
  whatsAppDropsSounds,
  type StickerApp,
} from "@/lib/sticker-share";
import { Haptic } from "@/lib/haptics";
import { reportError, track } from "@/lib/observe";
import { countExport, setResumeRoute } from "@/lib/settings";
import { ACCOUNTS_ENABLED } from "@/lib/auth/config";

export default function PackDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const packId = Number(id);
  const { pack, stickers, isLoading } = usePack(packId);
  const { unlockedPacks } = useLockState();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [adding, setAdding] = useState(false);
  const reorder = useReorder(
    stickers,
    (sticker) => String(sticker.id),
    (next) =>
      reorderStickers(
        packId,
        next.map((sticker) => sticker.id),
      ),
  );

  if (isLoading) {
    return null;
  }

  const leave = () =>
    router.canGoBack() ? router.back() : router.replace("/(pages)/(packs)");

  // Deleted, a stale link, or not a pack id at all: nothing here can be added to.
  if (!pack) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "" }} />
        <EmptyState
          icon={PackageX}
          title="Pack Not Found"
          description="This pack was deleted or doesn’t exist."
          action={{ label: "Back to Packs", onPress: leave }}
        />
      </Screen>
    );
  }

  if (pack.isLocked && !unlockedPacks.has(packId)) {
    return <LockScreen title={pack.name} onUnlock={() => unlockPack(packId)} />;
  }

  // One sound that breaks WhatsApp's rules makes it reject the whole pack: name the stickers, offer the rest.
  const confirmSounds = (app: StickerApp) => {
    if (app !== "whatsapp") return share(app, stickers);
    const issues = soundIssues(stickers);
    if (issues.length === 0) return share(app, stickers);
    Haptic.warning();
    const failed = new Set(issues.map(({ sticker }) => sticker.id));
    const rest = stickers.filter((sticker) => !failed.has(sticker.id));
    const list = issues
      .map(
        ({ sticker, problem }) =>
          `• ${sticker.name || "Untitled"}: ${SOUND_PROBLEM_TEXT[problem]}`,
      )
      .join("\n");
    Alert.alert(
      issues.length === 1
        ? "1 Sticker Can’t Go to WhatsApp"
        : `${issues.length} Stickers Can’t Go to WhatsApp`,
      `${list}\n\nWhatsApp rejects a pack if any sound breaks its rules. Export the other ${rest.length} sticker${rest.length === 1 ? "" : "s"} instead?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Export the Rest", onPress: () => void share(app, rest) },
      ],
    );
  };

  const share = async (app: StickerApp, selected: typeof stickers) => {
    if (sharing) return;
    setSharing(true);
    setLoadingOverlay(true);
    // If the system restarts the app while the other app is in front, it comes back to this pack.
    setResumeRoute(`/(pages)/(packs)/${packId}`);
    try {
      await sharePack(app, pack, selected);
      track("pack_exported", { app, stickers: selected.length });
      countExport();
      if (
        app === "whatsapp" &&
        selected.some((sticker) => sticker.soundPath) &&
        (await whatsAppDropsSounds())
      ) {
        showToast(
          "Sounds Need a Newer WhatsApp",
          "Update WhatsApp to hear this pack’s sounds. The stickers were added without them.",
        );
      }
    } catch (error) {
      track("pack_export_failed", { app });
      // Rule failures (too few stickers, no WhatsApp) are expected; anything else is worth seeing.
      if (!(error instanceof ShareError)) reportError(error);
      const message =
        error instanceof ShareError
          ? error.message
          : error instanceof Error &&
              "code" in error &&
              error.code === "ERR_APP_NOT_INSTALLED"
            ? error.message
            : "Something went wrong while sharing.";
      Haptic.error();
      showToast("Couldn’t Share Pack", message);
    } finally {
      setResumeRoute(null);
      setLoadingOverlay(false);
      setSharing(false);
    }
  };

  const menuItems: MenuItem[] = [
    {
      key: "edit",
      label: "Edit Pack",
      icon: Pencil,
      onPress: () =>
        router.push({
          pathname: "/(pages)/(packs)/new-pack",
          params: { packId },
        }),
    },
    ...(ACCOUNTS_ENABLED && stickers.length > 0
      ? [
          {
            key: "friends",
            label: pack.sharedId ? "Shared with Friends" : "Share with Friends",
            icon: Users,
            onPress: () =>
              router.push({
                pathname: "/(pages)/(packs)/share-pack",
                params: { packId },
              }),
          },
        ]
      : []),
    ...(stickers.length > 0
      ? [
          {
            key: "export",
            label: "Export Pack",
            icon: Share,
            items: [
              {
                key: "whatsapp",
                label: "WhatsApp",
                onPress: () => confirmSounds("whatsapp"),
              },
              {
                key: "telegram",
                label: "Telegram",
                onPress: () => confirmSounds("telegram"),
              },
            ],
          },
        ]
      : []),
    {
      key: "delete",
      label: "Delete Pack",
      icon: Trash2,
      destructive: true,
      confirm:
        stickers.length === 0
          ? `Delete “${pack.name}”?`
          : `Delete “${pack.name}” and its ${stickers.length} sticker${stickers.length === 1 ? "" : "s"}?`,
      onPress: () => {
        leave();
        deletePack(packId);
        relockPack(packId);
      },
    },
  ];

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: pack.name,
          headerRight: () =>
            reorder.editing ? (
              <HeaderButton label="Done" bold onPress={reorder.stopEditing} />
            ) : (
              <>
                <HeaderButton
                  icon={Ellipsis}
                  accessibilityLabel="Pack actions"
                  onPress={() => setMenuOpen((open) => !open)}
                />
              </>
            ),
        }}
      />
      {stickers.length === 0 ? (
        <EmptyState
          icon={Smile}
          title="No Stickers"
          description="Add your first sticker to this pack."
          action={{
            label: "Add Sticker",
            loading: adding,
            onPress: async () => {
              if (adding) return;
              setAdding(true);
              try {
                await startNewSticker(router, packId);
              } finally {
                setAdding(false);
              }
            },
          }}
        />
      ) : (
        <StickerMasonry
          reorder={reorder}
          onStickerPress={(sticker) =>
            router.push({
              pathname: "/(pages)/(packs)/sticker",
              params: { stickerId: sticker.id },
            })
          }
        />
      )}

      <Menu
        open={menuOpen}
        title={pack.name}
        items={menuItems}
        onClose={() => setMenuOpen(false)}
      />
    </Screen>
  );
}
