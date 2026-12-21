import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import {
  Box,
  Button,
  ListRow,
  ListSection,
  Screen,
  ScrollView,
  Text,
  TextField,
  showToast,
} from "@/components/ui";
import { Spacing } from "@/constants/theme";
import { BackupSection } from "@/components/backup-section";
import { useHeaderInset } from "@/hooks/use-header-inset";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { getAuthClient } from "@/lib/auth/client";
import { messageFor } from "@/lib/auth/messages";
import { Haptic } from "@/lib/haptics";
import { unregisterFriendNotifications } from "@/lib/push";
import { authenticateWithBiometrics, biometricsAvailable } from "@/lib/security";

type Device = {
  id: string;
  token: string;
  userAgent?: string | null;
  createdAt: Date | string;
};

const deviceName = (device: Device) =>
  device.userAgent?.split(" ")[0] || "Unknown device";

export default function Account() {
  const router = useRouter();
  const headerInset = useHeaderInset();
  const tabInset = useTabBarInset();
  const auth = getAuthClient();
  const { data: session, isPending } = auth.useSession();

  const [devices, setDevices] = useState<Device[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState("");

  const loadDevices = useCallback(async () => {
    const out = await auth.listSessions();
    if (!out.error && out.data) setDevices(out.data as Device[]);
  }, [auth]);

  useEffect(() => {
    if (!session) return;
    let live = true;
    auth.listSessions().then((out) => {
      if (live && !out.error && out.data) setDevices(out.data as Device[]);
    });
    return () => {
      live = false;
    };
  }, [session, auth]);

  // Signed out (or the session ended on the server): nothing to show here.
  useEffect(() => {
    if (!isPending && !session) router.back();
  }, [isPending, session, router]);

  const run = async (
    key: string,
    action: () => Promise<{ error: { code?: string; status?: number } | null }>,
    done?: () => void,
  ) => {
    setBusy(key);
    const out = await action();
    setBusy(null);
    if (out.error) {
      Haptic.error();
      showToast(messageFor(out.error));
      return;
    }
    Haptic.success();
    done?.();
  };

  const confirmDelete = async () => {
    // Face ID or Touch ID first when the phone has them; the password is asked either way.
    if (await biometricsAvailable()) {
      const verified = await authenticateWithBiometrics(
        "Delete your Stickerê account",
      );
      if (!verified) return;
    }
    if (!password) {
      showToast("Enter your password to delete the account.");
      return;
    }
    run("delete", () => auth.deleteUser({ password }));
  };

  if (!session) return <Screen />;

  return (
    <Screen>
      <ScrollView
        gap="xl"
        py="lg"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: headerInset + Spacing.sm,
          paddingBottom: tabInset,
        }}
      >
        <ListSection
          title="Account"
          footer="Your stickers stay on this device when you sign out."
        >
          <ListRow
            label={session.user.name || "Signed in"}
          />
          <ListRow
            label="Sign Out"
            tinted
            loading={busy === "out"}
            onPress={() =>
              run("out", async () => {
                // This phone stops getting the account's friend notifications.
                await unregisterFriendNotifications();
                return auth.signOut();
              })
            }
          />
        </ListSection>

        <BackupSection />

        <ListSection title="Devices">
          {devices.length === 0 ? (
            <ListRow label="This device" />
          ) : (
            devices.map((device) => {
              const isCurrent = device.token === session.session.token;
              return (
                <ListRow
                  key={device.id}
                  label={isCurrent ? "This device" : deviceName(device)}
                  detail={new Date(device.createdAt).toLocaleDateString()}
                  tinted={!isCurrent}
                  loading={busy === device.token}
                  onPress={
                    isCurrent
                      ? undefined
                      : () =>
                          run(
                            device.token,
                            () => auth.revokeSession({ token: device.token }),
                            loadDevices,
                          )
                  }
                />
              );
            })
          )}
          {devices.length > 1 ? (
            <ListRow
              label="Sign Out Everywhere Else"
              tinted
              loading={busy === "others"}
              onPress={() =>
                run("others", () => auth.revokeOtherSessions(), loadDevices)
              }
            />
          ) : null}
        </ListSection>

        <ListSection title="Change Password">
          <TextField
            placeholder="Current password"
            accessibilityLabel="Current password"
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            value={current}
            onChangeText={setCurrent}
          />
          <TextField
            placeholder="New password"
            accessibilityLabel="New password"
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            value={next}
            onChangeText={setNext}
          />
        </ListSection>
        <Box px="lg">
          <Button
            title="Update Password"
            variant="tinted"
            disabled={!current || !next}
            loading={busy === "password"}
            onPress={() =>
              run(
                "password",
                () =>
                  auth.changePassword({
                    currentPassword: current,
                    newPassword: next,
                    revokeOtherSessions: true,
                  }),
                () => {
                  setCurrent("");
                  setNext("");
                  showToast("Password updated");
                },
              )
            }
          />
        </Box>

        <Box gap="md">
          {deleting ? (
            <>
              <ListSection
                title="Delete Account"
                footer="This removes your account from the server. Stickers on this device are kept."
              >
                <TextField
                  placeholder="Password"
                  accessibilityLabel="Password"
                  secureTextEntry
                  autoComplete="current-password"
                  value={password}
                  onChangeText={setPassword}
                />
              </ListSection>
              <Box px="lg" gap="sm">
                <Button
                  title="Delete Account"
                  variant="destructive"
                  loading={busy === "delete"}
                  onPress={confirmDelete}
                />
                <Button
                  title="Cancel"
                  variant="plain"
                  onPress={() => setDeleting(false)}
                />
              </Box>
            </>
          ) : (
            <Box px="lg">
              <Button
                title="Delete Account"
                variant="destructive"
                onPress={() => setDeleting(true)}
              />
            </Box>
          )}
        </Box>
        <Text
          variant="footnote"
          color="secondaryLabel"
          style={{ marginHorizontal: 32 }}
        >
          Your account is kept on the Stickerê server. Your stickers are kept on
          this device.
        </Text>
      </ScrollView>
    </Screen>
  );
}
