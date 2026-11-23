import { EmptyState } from "@/components/empty-state";
import { colors } from "@/theme/colors";
import { ScrollView, useColorScheme } from "react-native";

export default function AquariumScreen() {
  useColorScheme();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{
        flexGrow: 1,
        backgroundColor: colors.systemBackground,
      }}
    >
      <EmptyState
        title="魚缸即將登場"
        message="先到「紀錄」拍下漁獲，圖鑑會先幫你保存每一條魚。虛擬魚缸游泳是後續版本。"
      />
    </ScrollView>
  );
}
