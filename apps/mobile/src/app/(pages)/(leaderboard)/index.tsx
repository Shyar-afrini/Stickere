import { Trophy } from "lucide-react-native";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BadgeStamp } from "@/components/badge-stamp";
import { Box, Icon, ScrollView, Text } from "@/components/ui";
import { Spacing } from "@/constants/theme";
import { useActivity } from "@/hooks/use-activity";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";

const COLUMNS = 2;

export default function LeaderboardScreen() {
  const insets = useSafeAreaInsets();
  const tabInset = useTabBarInset();
  const { width: screenWidth } = useWindowDimensions();

  // Counted from what you actually made, sent and shared on this phone.
  const { trophies } = useActivity();
  const earned = trophies.filter((badge) => badge.earned).length;
  const cell =
    (screenWidth - 2 * Spacing.lg - (COLUMNS - 1) * Spacing.lg) / COLUMNS;

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{
        paddingTop: insets.top + Spacing.lg,
        paddingBottom: tabInset + Spacing.xl,
        paddingHorizontal: Spacing.lg,
        gap: Spacing.xl,
      }}
    >
      <Box row align="center" gap="md">
        <Box
          center
          bg="systemBlue"
          radius="full"
          style={{ width: 44, height: 44 }}
        >
          <Icon icon={Trophy} size={22} color="onTint" />
        </Box>
        <Box flex={1}>
          <Text variant="title3" weight="bold">
            Trophies
          </Text>
          <Text variant="subheadline" color="secondaryLabel">
            {earned} of {trophies.length} earned
          </Text>
        </Box>
      </Box>

      <Box row style={{ flexWrap: "wrap", gap: Spacing.lg }}>
        {trophies.map((badge, index) => (
          <BadgeStamp key={badge.id} badge={badge} index={index} width={cell} />
        ))}
      </Box>
    </ScrollView>
  );
}
