import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { useRouter, type Href } from "expo-router";
import Storage from "expo-sqlite/kv-store";
import { useEffect } from "react";
import { Platform } from "react-native";

import { registerPushToken, unregisterPushToken } from "@/lib/social/client";

/**
 * Friend activity notifications (requests, new stickers in your pack, remixes), sent by the server through Expo's
 * push service. Optional: nothing breaks when permission is denied or the build has no push setup.
 */
const TOKEN_KEY = "pushToken";

/**
 * Asks once for permission (at a moment it makes sense: the friends screen), then tells the server where to send.
 * Safe to call often: an already-registered token is sent again so it follows whoever is signed in.
 */
export async function registerForFriendNotifications() {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return;
  try {
    let { status } = await Notifications.getPermissionsAsync();
    if (status === "undetermined") status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== "granted") return;
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("friends", {
        name: "Friends",
        importance: AndroidImportance.DEFAULT,
      });
    }
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    await registerPushToken(token, Platform.OS);
    Storage.setItemSync(TOKEN_KEY, token);
  } catch {
    // Simulators, builds without push credentials and offline phones simply get no notifications.
  }
}

/** Before signing out: stop this phone from getting the account's notifications. */
export async function unregisterFriendNotifications() {
  const token = Storage.getItemSync(TOKEN_KEY);
  if (!token) return;
  try {
    await unregisterPushToken(token);
  } catch {
    // The server drops tokens that stop working, so a failure here only delays that.
  }
  Storage.removeItemSync(TOKEN_KEY);
}

/** Opens the screen a tapped notification points at (`data.url`, an app path such as `/friends`). */
export function useNotificationLinks() {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const url = response?.notification.request.content.data?.url;
    if (typeof url !== "string" || !url.startsWith("/")) return;
    router.push(url as Href);
    // Handled: don't open it again when this screen re-renders.
    void Notifications.clearLastNotificationResponseAsync();
  }, [response, router]);
}
