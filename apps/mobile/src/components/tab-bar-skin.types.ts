import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";

import type { TextProps, TouchableProps } from "@/components/ui";
import type { Colors, TextVariant, ThemeColor } from "@/constants/theme";

type SurfaceProps = { style?: StyleProp<ViewStyle>; children?: ReactNode };

/**
 * How the floating tab bar looks on one platform. The bar's layout, gestures and animations live in
 * `src/app/(pages)/_layout.tsx` and are shared; only these looks differ: iOS glass
 * (`tab-bar-skin.tsx`) and Material 3 on Android (`tab-bar-skin.android.tsx`).
 */
export type TabBarSkin = {
  /** The pill's card, the panel the menu opens into. */
  Surface: (props: SurfaceProps) => ReactNode;
  /** The add button's face, and its corner radius. */
  Fab: (props: SurfaceProps) => ReactNode;
  fabRadius: number;
  /** Draw the pill's hairline outline (the glass has one; Material surfaces don't). */
  hairline: boolean;
  /** A shadow under the pill that follows the panel as it opens (Material elevation). */
  elevation?: ThemeColor;
  /** The sliding bubble behind the selected tab. */
  indicator: { fill: ThemeColor; border?: ThemeColor };
  tab: {
    active: ThemeColor;
    inactive: ThemeColor;
    activeStroke: number;
    label: TextVariant;
  };
  /** The menu button's chevron while the menu is open. */
  menuOpen: ThemeColor;
  /** Hairlines between the tabs, the menu button and the open menu. */
  divider: ThemeColor;
  tile: {
    fill: ThemeColor;
    icon: ThemeColor;
    label: ThemeColor;
    variant: TextVariant;
  };
  fabIcon: ThemeColor;
  /** The sheet's button the pill turns into: Close, or Save/Add filled with `tint`. */
  button: {
    variant: TextVariant;
    weight?: TextProps["weight"];
    label: ThemeColor;
    primaryLabel: ThemeColor;
    /** Close's own fill; without one it is the bare surface. */
    fill?: ThemeColor;
    tint: ThemeColor;
    /** Darken the tint a little, so white text reads on it. */
    shade: boolean;
    /** The tint's opacity while the sheet can't save yet, and when it can. */
    dim: number;
    ready: number;
  };
  /**
   * Pressed state for the bar's controls. `scale` for the sheet's button (it shrinks on iOS);
   * `onPrimary` when the control sits on the tint.
   */
  press: (
    theme: (typeof Colors)["light" | "dark"],
    options?: { scale?: boolean; onPrimary?: boolean },
  ) => Pick<TouchableProps, "feedback" | "android_ripple">;
  /** Clip each control to its rounded shape, so the pressed state stays inside it. */
  clipPress: boolean;
};
