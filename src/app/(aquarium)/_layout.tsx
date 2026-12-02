import { colors } from "@/theme/colors";
import { Stack } from "expo-router";
import { Platform } from "react-native";

export default function AquariumLayout() {
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerBackButtonDisplayMode: "minimal",
        ...Platform.select({
          ios: {
            headerTransparent: true,
            headerLargeTitleEnabled: false,
            headerBlurEffect: "none",
            headerStyle: { backgroundColor: "transparent" },
          },
          default: {
            headerStyle: { backgroundColor: colors.brand },
            headerTintColor: "#ffffff",
            headerTitleStyle: { color: "#ffffff" },
          },
        }),
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          title: "魚缸",
        }}
      />
    </Stack>
  );
}
