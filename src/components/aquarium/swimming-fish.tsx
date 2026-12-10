import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AsepritePlayer } from '@/components/aquarium/aseprite-player';
import { aquariumFishScale, loadResidentAtlas, type FishAtlas } from '@/data/fish-atlas-catalog';
import type { AquariumResident } from '@/data/types';
import { useSwimmingFish } from '@/hooks/use-swimming-fish';
import { colors } from '@/theme/colors';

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
  const [atlas, setAtlas] = useState<FishAtlas | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        // Load cached generated atlas only — no generate API.
        const loaded = await loadResidentAtlas(resident);
        if (!cancelled) {
          setAtlas(loaded);
          setLoadError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setAtlas(null);
          setLoadError(err instanceof Error ? err.message : '無法載入魚動畫');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [resident]);

  if (loadError || !atlas) {
    return (
      <View style={[styles.layer, { left: 16 + index * 12, top: 80 + index * 24 }]}>
        {loadError ? null : <ActivityIndicator color={colors.brandMuted} />}
      </View>
    );
  }

  return (
    <SwimmingFishReady
      resident={resident}
      atlas={atlas}
      scale={scale}
      tankWidth={tankWidth}
      tankHeight={tankHeight}
      index={index}
      opensEncyclopedia={opensEncyclopedia}
    />
  );
}

function SwimmingFishReady({
  resident,
  atlas,
  scale,
  tankWidth,
  tankHeight,
  index,
  opensEncyclopedia,
}: {
  resident: AquariumResident;
  atlas: FishAtlas;
  scale: number;
  tankWidth: number;
  tankHeight: number;
  index: number;
  opensEncyclopedia: boolean;
}) {
  const fish = useSwimmingFish({
    atlas,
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
          key={resident.id}
          source={{ uri: atlas.sourceUri }}
          sheet={atlas.sheet}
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
