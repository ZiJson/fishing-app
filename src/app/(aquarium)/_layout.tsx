import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Platform } from "react-native";

export default function AquariumLayout() {
  return (
    <>
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerBackButtonDisplayMode: "minimal",
          ...Platform.select({
            ios: {
              headerTransparent: true,
              headerLargeTitleShadowVisible: false,
              headerLargeStyle: { backgroundColor: "transparent" },
              headerBlurEffect: "none",
            },
            default: {
              headerStyle: { backgroundColor: "#FFFFFF" },
            },
          }),
        }}
      >
        <Stack.Screen
          name="index"
          options={{
            title: "魚缸",
            ...(Platform.OS === "ios" ? { headerLargeTitle: true } : {}),
          }}
        />
      </Stack>
      <StatusBar style="dark" />
    </>
  );
}
