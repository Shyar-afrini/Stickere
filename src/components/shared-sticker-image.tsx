import type { ImageStyle, StyleProp } from "react-native";

import { Image } from "@/components/ui";
import { Duration } from "@/constants/motion";
import { useAuthCookie } from "@/hooks/use-auth-cookie";
import { getAuthUrl } from "@/lib/auth/config";
import { stickerImagePath } from "@/lib/social/rules";

/**
 * A sticker from a shared pack, loaded from the server with the session cookie (friends-only files need it).
 * Cached on disk: a shared sticker never changes, so it loads once.
 */
export function SharedStickerImage({
  packId,
  stickerId,
  style,
  contentFit = "contain",
}: {
  packId: string;
  stickerId: string;
  style?: StyleProp<ImageStyle>;
  contentFit?: "contain" | "cover";
}) {
  const cookie = useAuthCookie();
  return (
    <Image
      source={cookie === null ? null : { uri: `${getAuthUrl()}${stickerImagePath(packId, stickerId)}`, headers: { cookie } }}
      cachePolicy="disk"
      recyclingKey={stickerId}
      contentFit={contentFit}
      transition={Duration.standard}
      style={style}
      accessibilityIgnoresInvertColors
    />
  );
}
