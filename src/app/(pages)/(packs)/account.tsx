import * as LocalAuthentication from "expo-local-authentication";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  useAccount,
  useAuth,
  useBiometricGate,
  useSessions,
  type SessionInfo,
} from "@authentik/auth/expo";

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
import { useHeaderInset } from "@/hooks/use-header-inset";
import { useTabBarInset } from "@/hooks/use-tab-bar-inset";
import { messageFor } from "@/lib/auth/messages";
import { useAuthMethods } from "@/lib/auth/methods";
import { Haptic } from "@/lib/haptics";

const deviceName = (session: SessionInfo) =>
  session.userAgent?.split(" ")[0] || "Unknown device";

export default function Account() {
  const router = useRouter();
  const headerInset = useHeaderInset();
  const tabInset = useTabBarInset();
  const auth = useAuth();
  const sessions = useSessions();
  const account = useAccount();
  const methods = useAuthMethods();
  const gate = useBiometricGate(LocalAuthentication);

  const [devices, setDevices] = useState<SessionInfo[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState("");

  const loadDevices = useCallback(async () => {
    const out = await sessions.list();
    if (!out.error) setDevices(out.sessions);
  }, [sessions]);

  useEffect(() => {
    if (auth.status !== "signed-in") return;
    let live = true;
    sessions.list().then((out) => {
      if (live && !out.error) setDevices(out.sessions);
    });
    return () => {
      live = false;
    };
    // Reload only when the signed-in state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.status]);

  // Signed out (or session ended on the server): nothing to show here.
  useEffect(() => {
    if (auth.status === "signed-out") router.back();
  }, [auth.status, router]);

  const run = async (
    key: string,
    action: () => Promise<{
      error: { code: Parameters<typeof messageFor>[0] } | null;
    }>,
    done?: () => void,
  ) => {
    setBusy(key);
    const out = await action();
    setBusy(null);
    if (out.error) {
      Haptic.error();
      showToast(messageFor(out.error.code));
      return;
    }
    Haptic.success();
    done?.();
  };

  const confirmDelete = async () => {
    // Biometrics first when the phone has them; the password below is asked either way.
    const verdict = await gate("Delete your Stickerê account");
    if (verdict === "failed") return;
    if (!password) {
      showToast("Enter your password to delete the account.");
      return;
    }
    run("delete", () => account.deleteAccount(password));
  };

  if (auth.status !== "signed-in") return <Screen />;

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
          footer={
            auth.offline
              ? "Can’t reach the server. Showing your last known account."
              : "Your stickers stay on this device when you sign out."
          }
        >
          <ListRow
            label={auth.user?.name || "Signed in"}
            detail={auth.user?.email ?? undefined}
          />
          <ListRow
            label="Sign Out"
            tinted
            loading={busy === "out"}
            onPress={() => run("out", auth.signOut)}
          />
        </ListSection>

        <ListSection title="Devices">
          {devices.length === 0 ? (
            <ListRow label="This device" />
          ) : (
            devices.map((device) => (
              <ListRow
                key={device.id}
                label={device.current ? "This device" : deviceName(device)}
                detail={new Date(device.createdAt).toLocaleDateString()}
                tinted={!device.current}
                loading={busy === device.token}
                onPress={
                  device.current
                    ? undefined
                    : () =>
                        run(
                          device.token,
                          () => sessions.revoke(device.token),
                          loadDevices,
                        )
                }
              />
            ))
          )}
          {devices.length > 1 ? (
            <ListRow
              label="Sign Out Everywhere Else"
              tinted
              loading={busy === "others"}
              onPress={() => run("others", sessions.revokeOthers, loadDevices)}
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
                  account.changePassword({
                    currentPassword: current,
                    newPassword: next,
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

        {methods?.accountDeletion ? (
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
        ) : null}
        <Text
          variant="footnote"
          color="secondaryLabel"
          style={{ marginHorizontal: 32 }}
        >
          Two-factor setup is managed on the account server for now.
        </Text>
      </ScrollView>
    </Screen>
  );
}
