import { useSyncExternalStore } from "react";
import { StyleSheet } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { LoadingScreen } from "@/components/loading-screen";

let visible = false;
const listeners = new Set<() => void>();

/** Covers the whole app, tab bar included, with the loading screen. Pair every `true` with a `false`. */
export function setLoadingOverlay(next: boolean) {
  if (visible === next) return;
  visible = next;
  listeners.forEach((listener) => listener());
}

/** Mounted once at the root, after the navigation, so it is drawn above everything in the app. */
export function LoadingOverlayHost() {
  const shown = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => visible,
  );

  if (!shown) return null;
  return (
    <Animated.View
      entering={FadeIn.duration(150)}
      exiting={FadeOut.duration(150)}
      style={StyleSheet.absoluteFill}
    >
      <LoadingScreen />
    </Animated.View>
  );
}
