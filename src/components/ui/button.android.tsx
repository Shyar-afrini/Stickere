import { MinTapSize, Radius } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";

import type { ButtonProps } from "./button";
import { Icon } from "./icon";
import { Pressable } from "./pressable";
import { Spinner } from "./spinner";
import { Text } from "./text";

/**
 * Material 3 buttons, with the same API as the iOS ones (`button.tsx`): `filled`, `tinted` (tonal),
 * `plain` (text button) and `destructive` (error-coloured text button). Pressed shows a ripple;
 * disabled is on-surface at 12% (container) and 38% (content).
 */
export function Button({
  title,
  icon,
  variant = "filled",
  disabled: disabledProp,
  loading = false,
  style,
  ...props
}: ButtonProps) {
  const theme = useTheme();
  const disabled = disabledProp || loading;

  const filled = variant === "filled";
  const tinted = variant === "tinted";
  const textColor = disabled
    ? "mdOnSurface"
    : filled
      ? "mdOnPrimary"
      : tinted
        ? "mdOnSecondaryContainer"
        : variant === "destructive"
          ? "systemRed"
          : "mdPrimary";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled, busy: loading }}
      disabled={disabled}
      feedback="none"
      android_ripple={{
        color: filled ? theme.mdRippleOnPrimary : theme.mdRipple,
        foreground: true,
      }}
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          minHeight: MinTapSize,
          paddingHorizontal: filled || tinted ? 24 : 12,
          borderRadius: Radius.full,
          overflow: "hidden",
          backgroundColor:
            filled || tinted
              ? disabled
                ? theme.mdDisabledContainer
                : filled
                  ? theme.mdPrimary
                  : theme.mdSecondaryContainer
              : undefined,
        },
        style,
      ]}
      {...props}
    >
      {loading ? (
        <Spinner />
      ) : (
        icon && (
          <Icon
            icon={icon}
            size={18}
            color={disabled ? "tertiaryLabel" : textColor}
          />
        )
      )}
      {title && (
        <Text
          variant="mdLabelLarge"
          color={textColor}
          style={disabled && { opacity: 0.38 }}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}
