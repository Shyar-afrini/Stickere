import { desc } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";
import { ImagePlus } from "lucide-react-native";
import type { ReactNode } from "react";
import { useWindowDimensions } from "react-native";

import { Box, EmptyState, Image, Pressable, Screen, ScrollView, Spinner } from "@/components/ui";
import { Spacing } from "@/constants/theme";
import { db } from "@/db";
import { inOpenPack } from "@/db/filters";
import { stickers, type Sticker } from "@/db/schema";
import { useHeaderInset } from "@/hooks/use-header-inset";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { getStickerUri } from "@/lib/sticker-storage";

const COLUMNS = 3;

/**
 * A grid of the user's own stickers (locked packs stay hidden) to pick one from: for a friend's pack, the weekly
 * challenge, or a drop on the map. `busyId` shows a spinner on the one being sent and pauses the others.
 */
export function StickerPicker({
  header,
  verb,
  busyId,
  onPick,
  emptyDescription,
}: {
  header?: ReactNode;
  /** "Add", "Enter", "Leave": read out before each sticker's name. */
  verb: string;
  busyId: number | null;
  onPick: (sticker: Sticker) => void;
  emptyDescription: string;
}) {
  const headerInset = useHeaderInset();
  const tabInset = useTabBarInset();
  const { width } = useWindowDimensions();
  const { data } = useLiveQuery(db.select().from(stickers).where(inOpenPack()).orderBy(desc(stickers.createdAt)));
  const cell = (width - 2 * Spacing.lg - (COLUMNS - 1) * Spacing.md) / COLUMNS;

  if (data.length === 0) {
    return (
      <Screen>
        <EmptyState icon={ImagePlus} title="No Stickers Yet" description={emptyDescription} />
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
        {header}
        <Box row style={{ flexWrap: "wrap", gap: Spacing.md }}>
          {data.map((sticker) => {
            const busy = busyId === sticker.id;
            return (
              <Pressable
                key={sticker.id}
                accessibilityRole="button"
                accessibilityLabel={`${verb} ${sticker.name}`}
                accessibilityState={{ busy, disabled: busyId !== null && !busy }}
                disabled={busyId !== null}
                onPress={() => onPick(sticker)}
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
