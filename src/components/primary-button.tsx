import * as Haptics from "expo-haptics";
import {
  ActivityIndicator,
  Pressable,
  Text,
  type PressableProps,
  useColorScheme,
} from "react-native";

import { colors } from "@/theme/colors";

type PrimaryButtonProps = PressableProps & {
  label: string;
  loading?: boolean;
  variant?: "primary" | "secondary" | "destructive";
};

export function PrimaryButton({
  label,
  loading = false,
  variant = "primary",
  disabled,
  onPress,
  ...rest
}: PrimaryButtonProps) {
  useColorScheme();
  const isDisabled = disabled || loading;

  const backgroundColor =
    variant === "primary"
      ? colors.brand
      : variant === "destructive"
        ? colors.systemRed
        : colors.secondarySystemBackground;

  const textColor =
    variant === "secondary" ? colors.label : "#ffffff";

  return (
    <Pressable
      accessibilityRole="button"
      disabled={isDisabled}
      onPress={(event) => {
        if (process.env.EXPO_OS === "ios") {
          void Haptics.selectionAsync();
        }
        onPress?.(event);
      }}
      style={({ pressed }) => ({
        backgroundColor,
        opacity: isDisabled ? 0.5 : pressed ? 0.85 : 1,
        paddingVertical: 14,
        paddingHorizontal: 18,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        minHeight: 48,
      })}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <Text style={{ color: textColor, fontSize: 17, fontWeight: "600" }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}
