import { useRouter } from "expo-router";
import type { ComponentProps } from "react";
import { SignInForm } from "@authentik/auth/expo-ui";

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
import { authMessages } from "@/lib/auth/messages";
import { Haptic } from "@/lib/haptics";

type Slots = NonNullable<ComponentProps<typeof SignInForm>["slots"]>;

// The package draws nothing itself: these slots map its form onto Stickerê's own components.
const slots: Slots = {
  Root: ({ children }) => <VStack gap="lg">{children}</VStack>,
  Field: ({ label, error, inputProps }) => (
    <Box gap="xs">
      <ListSection>
        <TextField
          placeholder={label}
          accessibilityLabel={label}
          {...inputProps}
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
    </Box>
  ),
  Button: ({ label, onPress, disabled, loading }) => (
    <Box px="lg">
      <Button
        title={label}
        onPress={onPress}
        disabled={disabled}
        loading={loading}
      />
    </Box>
  ),
  ErrorText: ({ children }) => (
    <Text variant="footnote" color="systemRed" style={{ marginHorizontal: 32 }}>
      {children}
    </Text>
  ),
};

export default function SignIn() {
  const router = useRouter();
  const headerInset = useHeaderInset();

  return (
    <Screen>
      <KeyboardAvoid>
        <ScrollView
          gap="xl"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingTop: headerInset + Spacing.lg }}
        >
          <Text variant="title2" style={{ marginHorizontal: 32 }}>
            Sign in to Stickerê
          </Text>
          <SignInForm
            slots={slots}
            messages={authMessages}
            onSignedIn={() => {
              Haptic.success();
              router.back();
            }}
          />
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
