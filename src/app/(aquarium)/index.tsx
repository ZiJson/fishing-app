import { AquariumTank } from "@/components/aquarium/aquarium-tank";
import { DEMO_AQUARIUM_CATCHES } from "@/components/aquarium/demo-catches";
import { EmptyState } from "@/components/empty-state";
import { useCatches } from "@/hooks/use-catches";
import { colors } from "@/theme/colors";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Text,
  View,
  useColorScheme,
} from "react-native";

export default function AquariumScreen() {
  useColorScheme();
  const { catches, loading, error } = useCatches();
  const [showDemo, setShowDemo] = useState(false);
  const tankCatches =
    catches.length > 0
      ? catches
      : showDemo && __DEV__
        ? DEMO_AQUARIUM_CATCHES
        : [];
  const immersive = !loading && !error && tankCatches.length > 0;

  return (
    <>
      <Stack.Screen
        options={{
          title: "魚缸",
          headerTintColor: immersive ? "#ffffff" : colors.label,
          headerTitleStyle: {
            color: immersive ? "#ffffff" : colors.label,
          },
          ...(Platform.OS !== "ios"
            ? {
                headerStyle: {
                  backgroundColor: immersive
                    ? colors.brand
                    : colors.systemBackground,
                },
              }
            : null),
        }}
      />
      <StatusBar style={immersive ? "light" : "dark"} />
      <AquariumBody
        catches={tankCatches}
        loading={loading}
        error={error}
        immersive={immersive}
        canShowDemo={__DEV__ && catches.length === 0 && !showDemo}
        onShowDemo={() => setShowDemo(true)}
      />
    </>
  );
}

function AquariumBody({
  catches,
  loading,
  error,
  immersive,
  canShowDemo,
  onShowDemo,
}: {
  catches: ReturnType<typeof useCatches>["catches"];
  loading: boolean;
  error: string | null;
  immersive: boolean;
  canShowDemo: boolean;
  onShowDemo: () => void;
}) {
  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  if (error) {
    return <EmptyState title="魚缸載入失敗" message={error} />;
  }

  if (!immersive) {
    return (
      <View style={styles.centered}>
        <EmptyState
          title="魚缸還是空的"
          message="到「紀錄」拍下漁獲後，魚會游進這個魚缸。圖鑑也會同步保存每一條。"
        />
        {canShowDemo ? (
          <Pressable
            accessibilityRole="button"
            onPress={onShowDemo}
            style={({ pressed }) => [
              styles.demoButton,
              { opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={styles.demoButtonLabel}>預覽示範魚缸（開發用）</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  const isDemoTank = catches[0]?.id.startsWith("demo-") ?? false;

  return (
    <AquariumTank catches={catches} opensEncyclopedia={!isDemoTank} />
  );
}

const styles = {
  centered: {
    flex: 1 as const,
    backgroundColor: colors.systemBackground,
    justifyContent: "center" as const,
  },
  demoButton: {
    alignSelf: "center" as const,
    marginTop: 16,
    marginHorizontal: 32,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.brandMuted,
  },
  demoButtonLabel: {
    fontSize: 15,
    fontWeight: "600" as const,
    color: colors.brand,
    textAlign: "center" as const,
  },
};
