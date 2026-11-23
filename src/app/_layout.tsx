import { DatabaseProvider } from "@/components/database-provider";
import { colors } from "@/theme/colors";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { Platform } from "react-native";

export default function RootLayout() {
  return (
    <DatabaseProvider>
      <NativeTabs
        minimizeBehavior="onScrollDown"
        iconColor={{
          default: "#8e8e93",
          selected: colors.brand,
        }}
        {...Platform.select({
          android: {
            tintColor: colors.brand,
            labelStyle: {
              color: "#8e8e93",
            },
            backgroundColor: "#FFFFFF",
            indicatorColor: colors.brandMuted,
            rippleColor: "#0b6e6b20",
          },
        })}
      >
        <NativeTabs.Trigger name="(aquarium)">
          <NativeTabs.Trigger.Icon
            sf={{ default: "fish", selected: "fish.fill" }}
            md="water"
          />
          <NativeTabs.Trigger.Label>魚缸</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="encyclopedia">
          <NativeTabs.Trigger.Icon
            sf={{ default: "book", selected: "book.fill" }}
            md="menu_book"
          />
          <NativeTabs.Trigger.Label>圖鑑</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="catch">
          <NativeTabs.Trigger.Icon
            sf={{ default: "camera", selected: "camera.fill" }}
            md="photo_camera"
          />
          <NativeTabs.Trigger.Label>紀錄</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    </DatabaseProvider>
  );
}
