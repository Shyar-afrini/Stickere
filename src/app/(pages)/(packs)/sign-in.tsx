import { useRouter } from "expo-router";
import { useState } from "react";

import {
  Box,
  Button,
  KeyboardAvoid,
  ListSection,
  Screen,
  ScrollView,
  Text,
  TextField,
  VStack,
} from "@/components/ui";
import { Spacing } from "@/constants/theme";
import { useHeaderInset } from "@/hooks/use-header-inset";
import { getAuthClient } from "@/lib/auth/client";
import { messageFor } from "@/lib/auth/messages";
import { Haptic } from "@/lib/haptics";
import { track } from "@/lib/observe";

export default function SignIn() {
  const router = useRouter();
  const headerInset = useHeaderInset();
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signUp = mode === "signUp";
  const disabled =
    busy || !email.trim() || !password || (signUp && !name.trim());

  const submit = async () => {
    setBusy(true);
    setError(null);
    const auth = getAuthClient();
    const out = signUp
      ? await auth.signUp.email({ name: name.trim(), email: email.trim(), password })
      : await auth.signIn.email({ email: email.trim(), password });
    setBusy(false);
    if (out.error) {
      Haptic.error();
      setError(messageFor(out.error));
      return;
    }
    track("signed_in", { method: signUp ? "sign_up" : "sign_in" });
    Haptic.success();
    router.back();
  };

  return (
    <Screen>
      <KeyboardAvoid>
        <ScrollView
          gap="xl"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingTop: headerInset + Spacing.lg }}
        >
          <Text variant="title2" style={{ marginHorizontal: 32 }}>
            {signUp ? "Create your account" : "Sign in to Stickerê"}
          </Text>
          <VStack gap="lg">
            <ListSection>
              {signUp ? (
                <TextField
                  placeholder="Name"
                  accessibilityLabel="Name"
                  autoComplete="name"
                  textContentType="name"
                  value={name}
                  onChangeText={setName}
                />
              ) : null}
              <TextField
                placeholder="Email"
                accessibilityLabel="Email"
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
                value={email}
                onChangeText={setEmail}
              />
              <TextField
                placeholder="Password"
                accessibilityLabel="Password"
                secureTextEntry
                autoComplete={signUp ? "new-password" : "current-password"}
                textContentType={signUp ? "newPassword" : "password"}
                value={password}
                onChangeText={setPassword}
              />
            </ListSection>
            {error ? (
              <Text
                variant="footnote"
                color="systemRed"
                style={{ marginHorizontal: 32 }}
              >
                {error}
              </Text>
            ) : null}
            <Box px="lg" gap="sm">
              <Button
                title={signUp ? "Create Account" : "Sign In"}
                onPress={submit}
                disabled={disabled}
                loading={busy}
              />
              <Button
                title={
                  signUp ? "I already have an account" : "Create an account"
                }
                variant="plain"
                disabled={busy}
                onPress={() => {
                  setError(null);
                  setMode(signUp ? "signIn" : "signUp");
                }}
              />
            </Box>
          </VStack>
          <Text
            variant="footnote"
            color="secondaryLabel"
            style={{ marginHorizontal: 32 }}
          >
            An account is optional. Your stickers stay on this device either
            way.
          </Text>
        </ScrollView>
      </KeyboardAvoid>
    </Screen>
  );
}
