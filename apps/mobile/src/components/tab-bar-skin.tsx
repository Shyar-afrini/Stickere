import { BlurView } from "expo-blur";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { useColorScheme } from "@/hooks/use-color-scheme";
import { useTheme } from "@/hooks/use-theme";
import { TAB_BAR_HEIGHT } from "@/hooks/use-tab-bar-inset";

import type { TabBarSkin } from "./tab-bar-skin.types";

/**
 * Glass: a thin, see-through backdrop blur of whatever scrolls underneath, a hairline rim, and light
 * catching its top edge.
 */
function Glass({ style, children }: Parameters<TabBarSkin["Surface"]>[0]) {
  const theme = useTheme();
  const dark = useColorScheme() === "dark";

  return (
    <BlurView
      intensity={60}
      tint={dark ? "systemThinMaterialDark" : "systemThinMaterialLight"}
      style={[styles.glass, { borderColor: theme.separator }, style]}
    >
      {/* The sheen covers the top of the surface only, so on the open panel it sits at its top edge. */}
      <View pointerEvents="none" style={styles.sheen}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="glass-sheen" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={theme.glassSheen} stopOpacity={1} />
              <Stop offset="1" stopColor={theme.glassSheen} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#glass-sheen)" />
        </Svg>
      </View>
      {children}
    </BlurView>
  );
}

/** iOS: the pill is Liquid-Glass-style frosted glass, tinted with the system blue. */
export const skin: TabBarSkin = {
  Surface: Glass,
  Fab: Glass,
  fabRadius: TAB_BAR_HEIGHT / 2,
  hairline: true,
  indicator: { fill: "systemFill", border: "separator" },
  tab: {
    active: "systemBlue",
    inactive: "systemGray",
    activeStroke: 2.5,
    label: "caption2",
  },
  menuOpen: "systemBlue",
  divider: "separator",
  tile: {
    fill: "systemFill",
    icon: "label",
    label: "secondaryLabel",
    variant: "caption2",
  },
  fabIcon: "label",
  button: {
    variant: "headline",
    weight: "semibold",
    label: "label",
    primaryLabel: "onTint",
    tint: "systemBlue",
    shade: true,
    dim: 0.7,
    ready: 0.95,
  },
  press: (_theme, options) => ({
    feedback: options?.scale ? "scale" : "opacity",
  }),
  clipPress: false,
};

const styles = StyleSheet.create({
  glass: {
    overflow: "hidden",
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
  },
  sheen: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: TAB_BAR_HEIGHT / 2,
  },
});
