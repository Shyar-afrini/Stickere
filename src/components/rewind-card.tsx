import type { ComponentRef, Ref } from "react";
import { View } from "react-native";

import { StampMark } from "@/components/stamp";
import { Box, Text } from "@/components/ui";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import type { Rewind } from "@/lib/rewind";

/**
 * The year on one card, made to be shared as a picture: totals, the favourite emoji and a few recent stickers.
 * The view is captured as it is drawn, so it has its own background and never collapses away.
 */
export function RewindCard({ rewind, ref }: { rewind: Rewind; ref?: Ref<ComponentRef<typeof View>> }) {
  const theme = useTheme();
  const stats = [
    { value: rewind.total, label: rewind.total === 1 ? "sticker" : "stickers" },
    { value: rewind.packCount, label: rewind.packCount === 1 ? "pack" : "packs" },
    { value: rewind.activeDays, label: rewind.activeDays === 1 ? "day" : "days" },
  ];
  return (
    <View
      ref={ref}
      collapsable={false}
      style={{
        backgroundColor: theme.systemIndigo,
        borderRadius: Spacing.xl,
        padding: Spacing.xl,
        gap: Spacing.lg,
        width: "100%",
        maxWidth: 340,
      }}
    >
      <Text variant="title2" weight="bold" color="onTint" align="center">
        My {rewind.year} in Stickers
      </Text>
      <Box row justify="space-around">
        {stats.map((stat) => (
          <Box key={stat.label} align="center">
            <Text variant="title1" weight="bold" color="onTint">
              {stat.value}
            </Text>
            <Text variant="footnote" color="onTint">
              {stat.label}
            </Text>
          </Box>
        ))}
      </Box>
      {rewind.recent.length > 0 && (
        <Box row justify="center" gap="md">
          {rewind.recent.slice(0, 3).map((sticker) => (
            <StampMark key={sticker.id} sticker={sticker} width={72} />
          ))}
        </Box>
      )}
      {rewind.topEmojis[0] && (
        <Text variant="callout" color="onTint" align="center">
          Favourite emoji: {rewind.topEmojis[0].label}
        </Text>
      )}
      <Text variant="caption1" weight="semibold" color="onTint" align="center">
        Made with Stickerê
      </Text>
    </View>
  );
}
