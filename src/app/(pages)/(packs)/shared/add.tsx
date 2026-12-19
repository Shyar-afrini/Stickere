import { desc } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ImagePlus } from "lucide-react-native";
import { useState } from "react";
import { useWindowDimensions } from "react-native";

import { SignedInGate } from "@/components/signed-in-gate";
import { Box, EmptyState, Image, Pressable, Screen, ScrollView, Spinner, Text, showToast } from "@/components/ui";
import { Spacing } from "@/constants/theme";
import { db } from "@/db";
import { inOpenPack } from "@/db/filters";
import { stickers, type Sticker } from "@/db/schema";
import { useHeaderInset } from "@/hooks/use-header-inset";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { track } from "@/lib/observe";
import { uploadSticker } from "@/lib/social/client";
import { withFeedback } from "@/lib/social/errors";
import { getStickerUri } from "@/lib/sticker-storage";

const COLUMNS = 3;

/** Picks one of your stickers to add to a friend's shared pack (or your own). Locked packs stay hidden. */
export default function AddToSharedPack() {
  return (
    <SignedInGate reason="Sign in to add stickers to your friends’ packs.">
      <AddSticker />
    </SignedInGate>
  );
}

function AddSticker() {
  const router = useRouter();
  const headerInset = useHeaderInset();
  const tabInset = useTabBarInset();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useLiveQuery(db.select().from(stickers).where(inOpenPack()).orderBy(desc(stickers.createdAt)));
  const [uploading, setUploading] = useState<number | null>(null);
  const cell = (width - 2 * Spacing.lg - (COLUMNS - 1) * Spacing.md) / COLUMNS;

  const add = async (sticker: Sticker) => {
    if (uploading !== null || !id) return;
    setUploading(sticker.id);
    const out = await withFeedback("Couldn’t Add Sticker", () => uploadSticker(id, sticker));
    setUploading(null);
    if (!out) return;
    track("shared_sticker_added", { remix: Boolean(sticker.remixOfId) });
    showToast("Sticker Added", `Your friends can see it in “${out.pack.name}”.`);
    router.back();
  };

  if (data.length === 0) {
    return (
      <Screen>
        <EmptyState
          icon={ImagePlus}
          title="No Stickers Yet"
          description="Make a sticker first, then come back to add it to this pack."
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{
          paddingTop: headerInset + Spacing.lg,
          paddingBottom: tabInset + Spacing.xl,
          paddingHorizontal: Spacing.lg,
          gap: Spacing.lg,
        }}
      >
        <Text variant="subheadline" color="secondaryLabel">
          Tap a sticker to add it. Remixes keep the credit to whoever made the original.
        </Text>
        <Box row style={{ flexWrap: "wrap", gap: Spacing.md }}>
          {data.map((sticker) => {
            const busy = uploading === sticker.id;
            return (
              <Pressable
                key={sticker.id}
                accessibilityRole="button"
                accessibilityLabel={`Add ${sticker.name}`}
                accessibilityState={{ busy, disabled: uploading !== null && !busy }}
                disabled={uploading !== null}
                onPress={() => void add(sticker)}
                style={{ width: cell }}
              >
                <Box bg="secondarySystemGroupedBackground" radius="md" p="sm" aspectRatio={1} center>
                  <Image
                    source={{ uri: getStickerUri(sticker.path) }}
                    style={{ width: cell - 2 * Spacing.sm, height: cell - 2 * Spacing.sm, opacity: busy ? 0.4 : 1 }}
                  />
                  {busy && (
                    <Box center style={{ position: "absolute", inset: 0 }}>
                      <Spinner />
                    </Box>
                  )}
                </Box>
              </Pressable>
            );
          })}
        </Box>
      </ScrollView>
    </Screen>
  );
}
