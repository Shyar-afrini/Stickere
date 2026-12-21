import type { ImageStyle, StyleProp } from "react-native";

import { Image } from "@/components/ui";
import { Duration } from "@/constants/motion";
import { useAuthCookie } from "@/hooks/use-auth-cookie";
import { getAuthUrl } from "@/lib/auth/config";
import { stickerImagePath } from "@stickere/shared/social/rules";

type Look = { style?: StyleProp<ImageStyle>; contentFit?: "contain" | "cover" };

/**
 * A picture from the Stickerê server (`path` such as `/api/drops/<id>/image`), loaded with the session cookie since
 * friends-only files need it. Cached on disk: these pictures never change, so each loads once.
 */
export function RemoteImage({ path, cacheKey, style, contentFit = "contain" }: Look & { path: string; cacheKey: string }) {
  const cookie = useAuthCookie();
  return (
    <Image
      source={cookie === null ? null : { uri: `${getAuthUrl()}${path}`, headers: { cookie } }}
      cachePolicy="disk"
      recyclingKey={cacheKey}
      contentFit={contentFit}
      transition={Duration.standard}
      style={style}
      accessibilityIgnoresInvertColors
    />
  );
}

/** A sticker from a shared pack. */
export function SharedStickerImage({ packId, stickerId, ...look }: Look & { packId: string; stickerId: string }) {
  return <RemoteImage path={stickerImagePath(packId, stickerId)} cacheKey={stickerId} {...look} />;
}
