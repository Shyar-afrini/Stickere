import { useRouter } from "expo-router";
import { Users } from "lucide-react-native";

import { SharedStickerImage } from "@/components/shared-sticker-image";
import { Box, Icon, Pressable, Text } from "@/components/ui";
import { Spacing } from "@/constants/theme";
import { Haptic } from "@/lib/haptics";
import type { SharedPackSummary } from "@stickere/shared/social/rules";

const COVER = 64;

/** A shared pack in a list: its first sticker, name, owner and size. Opens the pack. */
export function SharedPackRow({ pack }: { pack: SharedPackSummary }) {
  const router = useRouter();
  const by = pack.isMine ? "You" : `@${pack.owner.handle}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${pack.name}, by ${by}, ${pack.stickerCount} stickers`}
      onPress={() => {
        Haptic.tap();
        router.push({ pathname: "/(pages)/(packs)/shared/[id]", params: { id: pack.id } });
      }}
    >
      <Box row align="center" gap="md" p="md" bg="secondarySystemGroupedBackground" radius="lg">
        <Box center bg="tertiarySystemFill" radius="md" overflow="hidden" style={{ width: COVER, height: COVER }}>
          {pack.coverStickerId ? (
            <SharedStickerImage
              packId={pack.id}
              stickerId={pack.coverStickerId}
              style={{ width: COVER - Spacing.sm, height: COVER - Spacing.sm }}
            />
          ) : (
            <Icon icon={Users} size={24} color="systemGray2" />
          )}
        </Box>
        <Box flex={1} gap="xs">
          <Text variant="headline" numberOfLines={1}>
            {pack.name}
          </Text>
          <Text variant="subheadline" color="secondaryLabel" numberOfLines={1}>
            {by} · {pack.stickerCount} sticker{pack.stickerCount === 1 ? "" : "s"}
            {pack.friendsCanAdd ? " · Open to friends" : ""}
            {pack.saveCount > 0 ? ` · ${pack.saveCount} save${pack.saveCount === 1 ? "" : "s"}` : ""}
          </Text>
        </Box>
      </Box>
    </Pressable>
  );
}

