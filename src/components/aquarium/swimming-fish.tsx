import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AsepritePlayer } from '@/components/aquarium/aseprite-player';
import { aquariumFishScale } from '@/data/fish-atlas-catalog';
import type { AquariumResident } from '@/data/types';
import { useSwimmingFish } from '@/hooks/use-swimming-fish';

type Props = {
  resident: AquariumResident;
  tankWidth: number;
  tankHeight: number;
  index: number;
  opensEncyclopedia?: boolean;
};

export function SwimmingFish({
  resident,
  tankWidth,
  tankHeight,
  index,
  opensEncyclopedia = true,
}: Props) {
  const scale = aquariumFishScale(resident.resolution);
  const fish = useSwimmingFish({
    sampleId: resident.sampleId,
    resolutionId: resident.resolution,
    tankW: tankWidth,
    tankH: tankHeight,
    scale,
    index,
    enabled: tankWidth > 0 && tankHeight > 0,
  });

  return (
    <View
      style={[
        styles.layer,
        {
          transform: [{ translateX: fish.x }, { translateY: fish.y }],
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${resident.species}，開啟圖鑑`}
        disabled={!opensEncyclopedia}
        onPress={() => {
          if (opensEncyclopedia) {
            router.push(`/encyclopedia/${resident.catchId}`);
          }
        }}
        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
      >
        <AsepritePlayer
          key={`${resident.id}-${resident.resolution}`}
          source={fish.atlas.source}
          sheet={fish.atlas.sheet}
          tag={fish.activeTag}
          playing
          loopMode={fish.action != null ? 'once' : 'loop'}
          fpsOverride={fish.animFps}
          scale={scale}
          facing={fish.facing}
          awaitNeutral={fish.awaitNeutral}
          neutralLocalFrame={fish.neutralLocalFrame}
          onNeutral={fish.onNeutral}
          onComplete={fish.onComplete}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
