import { MAX_AQUARIUM_FISH } from "@/components/aquarium/fish-motion";
import { SwimmingFish } from "@/components/aquarium/swimming-fish";
import type { CatchRecord } from "@/data/types";
import { colors } from "@/theme/colors";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type AquariumTankProps = {
  catches: CatchRecord[];
  opensEncyclopedia?: boolean;
};

type TankSize = {
  width: number;
  height: number;
};

export function AquariumTank({
  catches,
  opensEncyclopedia = true,
}: AquariumTankProps) {
  const insets = useSafeAreaInsets();
  const [tankSize, setTankSize] = useState<TankSize>({ width: 0, height: 0 });
  const residents = catches.slice(0, MAX_AQUARIUM_FISH);
  const overflow = Math.max(0, catches.length - residents.length);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setTankSize((prev) =>
      prev.width === width && prev.height === height ? prev : { width, height },
    );
  }, []);

  return (
    <View style={styles.root} onLayout={onLayout}>
      <View pointerEvents="none" style={styles.waterTop} />
      <View pointerEvents="none" style={styles.waterMid} />
      <View pointerEvents="none" style={styles.waterDeep} />
      <View pointerEvents="none" style={styles.caustic} />
      <View pointerEvents="none" style={styles.sand} />

      {tankSize.width > 0 && tankSize.height > 0
        ? residents.map((item, index) => (
            <SwimmingFish
              key={item.id}
              catchRecord={item}
              tankWidth={tankSize.width}
              tankHeight={tankSize.height}
              index={index}
              opensEncyclopedia={opensEncyclopedia}
            />
          ))
        : null}

      <View
        pointerEvents="none"
        style={[styles.caption, { paddingBottom: Math.max(insets.bottom, 12) }]}
      >
        <Text style={styles.captionTitle}>
          {residents.length === 1
            ? "1 條魚在魚缸裡游動"
            : `${residents.length} 條魚在魚缸裡游動`}
        </Text>
        <Text style={styles.captionBody}>
          {overflow > 0
            ? `顯示最近 ${MAX_AQUARIUM_FISH} 條${opensEncyclopedia ? "；點魚可打開圖鑑" : ""}。`
            : opensEncyclopedia
              ? "點一下魚，打開圖鑑紀錄。"
              : "示範預覽：真實漁獲入帳後會出現在這裡。"}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: "#0a4f4d",
  },
  waterTop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#9ad5d1",
    opacity: 0.55,
  },
  waterMid: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "28%",
    bottom: "22%",
    backgroundColor: "#2f8f8a",
    opacity: 0.7,
  },
  waterDeep: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "55%",
    bottom: 0,
    backgroundColor: colors.brand,
  },
  caustic: {
    position: "absolute",
    left: "8%",
    right: "18%",
    top: "8%",
    height: "18%",
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  sand: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "9%",
    backgroundColor: "rgba(214, 196, 150, 0.35)",
  },
  caption: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 8,
    gap: 2,
  },
  captionTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "rgba(255,255,255,0.92)",
  },
  captionBody: {
    fontSize: 13,
    color: "rgba(255,255,255,0.72)",
  },
});
