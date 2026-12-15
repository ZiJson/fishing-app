import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SwimmingFish } from '@/components/aquarium/swimming-fish';
import type { AquariumResident } from '@/data/types';

export const MAX_AQUARIUM_FISH = 12;

/** Outdoor lake palette — cool open water, not indoor tank glass. */
export const LAKE = {
  skyTop: '#9EC4E8',
  skyHorizon: '#D7E8F4',
  hillFar: '#4A6B58',
  hillNear: '#355545',
  waterSurface: '#6BB3C4',
  waterMid: '#2F7A8A',
  waterDeep: '#163F4A',
  reedDark: '#2F4A28',
  reedMid: '#4A6B34',
  reedLight: '#6B8A42',
  shore: '#6E5A3C',
  shoreWet: '#4A4A32',
  shimmer: 'rgba(255,255,255,0.22)',
} as const;

type AquariumTankProps = {
  residents: AquariumResident[];
  opensEncyclopedia?: boolean;
};

type TankSize = {
  width: number;
  height: number;
};

export function AquariumTank({ residents, opensEncyclopedia = true }: AquariumTankProps) {
  const insets = useSafeAreaInsets();
  const [tankSize, setTankSize] = useState<TankSize>({ width: 0, height: 0 });
  const shown = residents.slice(0, MAX_AQUARIUM_FISH);
  const overflow = Math.max(0, residents.length - shown.length);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setTankSize((prev) =>
      prev.width === width && prev.height === height ? prev : { width, height }
    );
  }, []);

  return (
    <View style={styles.root} onLayout={onLayout}>
      <LakeBackdrop />

      {tankSize.width > 0 && tankSize.height > 0
        ? shown.map((item, index) => (
            <SwimmingFish
              key={item.id}
              resident={item}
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
          {shown.length === 1 ? '1 條魚在湖裡游動' : `${shown.length} 條魚在湖裡游動`}
        </Text>
        <Text style={styles.captionBody}>
          {overflow > 0
            ? `顯示最近 ${MAX_AQUARIUM_FISH} 條${opensEncyclopedia ? '；點魚可打開圖鑑' : ''}。`
            : opensEncyclopedia
              ? '點一下魚，打開圖鑑紀錄。'
              : '從圖鑑紀錄按「加入魚缸」後會出現在這裡。'}
        </Text>
      </View>
    </View>
  );
}

function LakeBackdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* Sky → open lake water */}
      <LinearGradient
        colors={[LAKE.skyTop, LAKE.skyHorizon, LAKE.waterSurface, LAKE.waterMid, LAKE.waterDeep]}
        locations={[0, 0.16, 0.28, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Far treeline / hills */}
      <View style={styles.hillFar} />
      <View style={[styles.hillFar, styles.hillFarRight]} />
      <View style={styles.hillNear} />
      <View style={[styles.hillNear, styles.hillNearLeft]} />

      {/* Soft surface glare (open water, not tank glass) */}
      <View style={styles.surfaceGlare} />
      <View style={styles.surfaceRipple} />

      {/* Nearshore reeds / water plants */}
      <View style={styles.reedBankLeft}>
        <Reed x={0} h={52} w={5} color={LAKE.reedDark} />
        <Reed x={10} h={68} w={4} color={LAKE.reedMid} />
        <Reed x={18} h={44} w={5} color={LAKE.reedLight} />
        <Reed x={28} h={60} w={4} color={LAKE.reedDark} />
        <Reed x={36} h={38} w={5} color={LAKE.reedMid} />
        <Reed x={48} h={72} w={4} color={LAKE.reedDark} />
        <Reed x={58} h={48} w={5} color={LAKE.reedLight} />
      </View>
      <View style={styles.reedBankRight}>
        <Reed x={0} h={58} w={5} color={LAKE.reedMid} />
        <Reed x={12} h={74} w={4} color={LAKE.reedDark} />
        <Reed x={22} h={42} w={5} color={LAKE.reedLight} />
        <Reed x={32} h={64} w={4} color={LAKE.reedMid} />
        <Reed x={42} h={50} w={5} color={LAKE.reedDark} />
      </View>

      {/* Lily pad accents mid-water */}
      <View style={styles.lilyA} />
      <View style={styles.lilyB} />

      {/* Lakebed / muddy shore shelf */}
      <LinearGradient
        colors={['transparent', 'rgba(74,74,50,0.35)', LAKE.shoreWet, LAKE.shore]}
        locations={[0, 0.25, 0.55, 1]}
        style={styles.lakebed}
      />
    </View>
  );
}

function Reed({
  x,
  h,
  w,
  color,
}: {
  x: number;
  h: number;
  w: number;
  color: string;
}) {
  return (
    <View
      style={{
        position: 'absolute',
        left: x,
        bottom: 0,
        width: w,
        height: h,
        borderTopLeftRadius: w,
        borderTopRightRadius: w,
        backgroundColor: color,
        opacity: 0.92,
        transform: [{ rotate: x % 20 < 10 ? '-4deg' : '5deg' }],
      }}
    />
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: LAKE.waterDeep,
  },
  hillFar: {
    position: 'absolute',
    left: '-8%',
    width: '62%',
    top: '11%',
    height: '12%',
    borderTopLeftRadius: 120,
    borderTopRightRadius: 160,
    backgroundColor: LAKE.hillFar,
    opacity: 0.85,
  },
  hillFarRight: {
    left: '48%',
    width: '58%',
    top: '13%',
    height: '11%',
    borderTopLeftRadius: 140,
    borderTopRightRadius: 100,
    opacity: 0.75,
  },
  hillNear: {
    position: 'absolute',
    right: '-6%',
    width: '48%',
    top: '17%',
    height: '10%',
    borderTopLeftRadius: 100,
    borderTopRightRadius: 80,
    backgroundColor: LAKE.hillNear,
    opacity: 0.9,
  },
  hillNearLeft: {
    left: '-10%',
    right: undefined,
    width: '36%',
    top: '18%',
    height: '9%',
    borderTopLeftRadius: 80,
    borderTopRightRadius: 110,
  },
  surfaceGlare: {
    position: 'absolute',
    left: '12%',
    right: '22%',
    top: '24%',
    height: '7%',
    borderRadius: 40,
    backgroundColor: LAKE.shimmer,
  },
  surfaceRipple: {
    position: 'absolute',
    left: '35%',
    width: '28%',
    top: '29%',
    height: '2.5%',
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  reedBankLeft: {
    position: 'absolute',
    left: 6,
    bottom: '7%',
    width: 72,
    height: 80,
  },
  reedBankRight: {
    position: 'absolute',
    right: 4,
    bottom: '8%',
    width: 56,
    height: 80,
  },
  lilyA: {
    position: 'absolute',
    left: '22%',
    bottom: '18%',
    width: 28,
    height: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(58, 96, 48, 0.55)',
  },
  lilyB: {
    position: 'absolute',
    right: '28%',
    bottom: '26%',
    width: 22,
    height: 8,
    borderRadius: 12,
    backgroundColor: 'rgba(74, 110, 52, 0.45)',
  },
  lakebed: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '14%',
  },
  caption: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 8,
    gap: 2,
  },
  captionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.94)',
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  captionBody: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.78)',
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});
