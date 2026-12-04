import { useCallback, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ModeTabs } from '@/components/mode-tabs';
import { SpritePlayer } from '@/components/sprite-player';
import { DEFAULT_RESOLUTION, fishSamples, LAB_RESOLUTIONS, samplesById } from '@/data/fish-sheet';
import { useAquariumFish } from '@/hooks/use-aquarium-fish';
import type { LabResolutionId, LabSampleId } from '@/types/entities';

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function sampleLabel(id: LabSampleId): string {
  switch (id) {
    case 'bass-ai':
      return 'Bass AI';
    case 'trout-ai':
      return 'Trout AI';
    case 'shark-ai':
      return 'Shark AI';
    default:
      return id;
  }
}

/**
 * Free / Aquarium mode — autonomous fish in a simple 2D tank.
 * No manual stance/action controls; uses Idle/Swim/Turn + neutral handoffs.
 */
export function AquariumScreen() {
  const [sample, setSample] = useState<LabSampleId>('bass-ai');
  const [resolution, setResolution] = useState<LabResolutionId>(DEFAULT_RESOLUTION);
  const [tankW, setTankW] = useState(360);
  const [tankH, setTankH] = useState(280);

  const sampleMeta = samplesById[sample];
  // Slightly smaller default so the fish has room to cruise.
  const scale = resolution === '96x48' ? 3 : resolution === '64x32' ? 4 : 6;

  const fish = useAquariumFish({
    sampleId: sample,
    resolutionId: resolution,
    tankW,
    tankH,
    scale,
    enabled: true,
  });

  const onTankLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setTankW(width);
      setTankH(height);
    }
  }, []);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <ModeTabs />
        <Text style={styles.brand}>Aquarium</Text>
        <Text style={styles.sub}>Free mode · autonomous swim · nearest-neighbor</Text>
      </View>

      <View style={styles.tankWrap}>
        <View style={styles.tank} onLayout={onTankLayout}>
          <View style={styles.waterTop} />
          <View style={styles.floor} />
          <View
            style={[
              styles.fishLayer,
              {
                transform: [{ translateX: fish.x }, { translateY: fish.y }],
              },
            ]}
          >
            <SpritePlayer
              // Remount only on sample/resolution — action sheet swaps stay mounted.
              key={`${sample}-${resolution}`}
              sheets={samplesById[sample].sheets[resolution]}
              action={fish.activeClip.action}
              sheetFrame={fish.sheetFrame}
              scale={scale}
              facing={fish.facing}
            />
          </View>
        </View>
        <Text style={styles.hint}>
          {sampleMeta.name} · {fish.activeClip.name}
          {fish.action ? ' (action)' : ` · ${fish.phase}`} · {fish.activeClip.action}-sheet ·{' '}
          {Math.round(fish.horizontalSpeed)} px/s · {fish.animFps} fps · face {fish.facing}
        </Text>
      </View>

      <View style={styles.controls}>
        <Text style={styles.section}>Fish sample</Text>
        <View style={styles.row}>
          {fishSamples.map((s) => (
            <Chip
              key={s.id}
              label={sampleLabel(s.id)}
              selected={sample === s.id}
              onPress={() => setSample(s.id)}
            />
          ))}
        </View>
        <Text style={styles.section}>Resolution</Text>
        <View style={styles.row}>
          {LAB_RESOLUTIONS.map((r) => (
            <Chip
              key={r.id}
              label={r.label}
              selected={resolution === r.id}
              onPress={() => setResolution(r.id)}
            />
          ))}
        </View>
        <Text style={styles.note}>
          No manual controls — cruises (swim1/2), bursts (swim2), idles (random idle1/2/3), and
          turns (random turn1/2) at walls or on its own. Samples: Bass AI · Trout AI · Shark AI.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#e7f3f1',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 4,
  },
  brand: {
    fontSize: 28,
    fontWeight: '700',
    color: '#143032',
    letterSpacing: -0.5,
  },
  sub: {
    fontSize: 14,
    color: '#4a6a6c',
  },
  tankWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
  tank: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    height: 320,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: '#6aa8b6',
    borderBottomWidth: 4,
    borderBottomColor: '#3d6e7a',
  },
  waterTop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 28,
    backgroundColor: 'rgba(232,246,244,0.18)',
  },
  floor: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 36,
    backgroundColor: '#c4a574',
    opacity: 0.55,
  },
  fishLayer: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  hint: {
    fontSize: 12,
    color: '#5a787a',
    textAlign: 'center',
  },
  controls: {
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 8,
  },
  section: {
    fontSize: 13,
    fontWeight: '600',
    color: '#3d5a5c',
    marginTop: 4,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#d9ebe8',
  },
  chipSelected: {
    backgroundColor: '#2e8b8c',
  },
  chipText: {
    fontSize: 15,
    color: '#1a3335',
    fontWeight: '500',
  },
  chipTextSelected: {
    color: '#f5fffe',
  },
  note: {
    marginTop: 8,
    fontSize: 13,
    color: '#5a787a',
    lineHeight: 18,
  },
});
