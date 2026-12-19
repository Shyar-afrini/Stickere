import { StyleSheet } from "react-native";

import { Box } from "@/components/ui/box";
import { Radius, Shadows } from "@/constants/theme";

import type { TabBarSkin } from "./tab-bar-skin.types";

/** Material 3 floating toolbar: a solid tonal container, no blur and no outline. */
function Surface({ style, children }: Parameters<TabBarSkin["Surface"]>[0]) {
  return (
    <Box bg="mdSurfaceContainer" overflow="hidden" style={style}>
      {children}
    </Box>
  );
}

/** Material 3 FAB: primary container, the "large" rounded-square shape, level 3 elevation. */
function Fab({ style, children }: Parameters<TabBarSkin["Fab"]>[0]) {
  return (
    <Box bg="mdPrimaryContainer" overflow="hidden" style={[style, styles.fab]}>
      {children}
    </Box>
  );
}

/**
 * Android: the same pill, drawn as a Material 3 Expressive floating toolbar beside its FAB, with the
 * tonal active indicator, filled and tonal buttons, and ripples for the pressed state.
 */
export const skin: TabBarSkin = {
  Surface,
  Fab,
  fabRadius: Radius.mdLarge,
  hairline: false,
  elevation: "mdSurfaceContainer",
  indicator: { fill: "mdSecondaryContainer" },
  tab: {
    active: "mdOnSecondaryContainer",
    inactive: "mdOnSurfaceVariant",
    activeStroke: 2.25,
    label: "mdLabelMedium",
  },
  menuOpen: "mdPrimary",
  divider: "mdOutlineVariant",
  tile: {
    fill: "mdSecondaryContainer",
    icon: "mdOnSecondaryContainer",
    label: "mdOnSurfaceVariant",
    variant: "mdLabelMedium",
  },
  fabIcon: "mdOnPrimaryContainer",
  button: {
    variant: "mdTitleMedium",
    label: "mdOnSecondaryContainer",
    primaryLabel: "mdOnPrimary",
    fill: "mdSecondaryContainer",
    tint: "mdPrimary",
    shade: false,
    dim: 0.5,
    ready: 1,
  },
  press: (theme, options) => ({
    feedback: "none",
    android_ripple: {
      color: options?.onPrimary ? theme.mdRippleOnPrimary : theme.mdRipple,
      foreground: true,
    },
  }),
  clipPress: true,
};

const styles = StyleSheet.create({
  // Shape and level 3 elevation; the hairline the glass button has is dropped.
  fab: { borderRadius: Radius.mdLarge, borderWidth: 0, ...Shadows.floating },
});
