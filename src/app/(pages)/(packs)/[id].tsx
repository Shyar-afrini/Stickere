import {
  Ellipsis,
  PackageX,
  Pencil,
  Share,
  Smile,
  Trash2,
} from "lucide-react-native";
import { useState } from "react";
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
import { ShareError, sharePack, type StickerApp } from "@/lib/sticker-share";
import { Haptic } from "@/lib/haptics";
import { reportError, track } from "@/lib/observe";
import { setResumeRoute } from "@/lib/settings";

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

  const share = async (app: StickerApp) => {
    if (sharing) return;
    setSharing(true);
    setLoadingOverlay(true);
    // If the system restarts the app while the other app is in front, it comes back to this pack.
    setResumeRoute(`/(pages)/(packs)/${packId}`);
    try {
      await sharePack(app, pack, stickers);
      track("pack_exported", { app, stickers: stickers.length });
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
                onPress: () => share("whatsapp"),
              },
              {
                key: "telegram",
                label: "Telegram",
                onPress: () => share("telegram"),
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
