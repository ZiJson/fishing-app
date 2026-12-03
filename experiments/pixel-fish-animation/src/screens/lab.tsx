import { useCallback, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LabControls } from "@/components/lab-controls";
import { SpritePlayer } from "@/components/sprite-player";
import {
  clipsById,
  DEFAULT_RESOLUTION,
  DEFAULT_SAMPLE,
  getSprite,
  samplesById,
} from "@/data/fish-sheet";
import { useSpriteAnimation } from "@/hooks/use-sprite-animation";
import type { LabAnimationName, LabResolutionId, LabSampleId } from "@/types/entities";

export function LabScreen() {
  const [sample, setSample] = useState<LabSampleId>(DEFAULT_SAMPLE);
  const [resolution, setResolution] = useState<LabResolutionId>(DEFAULT_RESOLUTION);
  const [animation, setAnimation] = useState<LabAnimationName>("swim");
  const [fps, setFps] = useState(10);
  const [scale, setScale] = useState(8);
  const [playing, setPlaying] = useState(true);

  const clip = clipsById[animation];
  const sprite = getSprite(sample, resolution);
  const sampleMeta = samplesById[sample];

  const { localFrame, sheetFrame, restart } = useSpriteAnimation({
    clip,
    fpsOverride: fps,
    playing,
  });

  const onAnimationChange = useCallback((name: LabAnimationName) => {
    setAnimation(name);
    setPlaying(true);
  }, []);

  const onSampleChange = useCallback((id: LabSampleId) => {
    setSample(id);
    setPlaying(true);
  }, []);

  const onResolutionChange = useCallback((id: LabResolutionId) => {
    setResolution(id);
    // Drop scale a bit at larger canvases so the stage still fits on phone.
    if (id === "96x48") setScale((s) => Math.min(s, 4));
    else if (id === "64x32") setScale((s) => Math.min(s, 6));
    setPlaying(true);
  }, []);

  const frameLabel = useMemo(
    () =>
      `${sampleMeta.name} · ${sprite.frameWidth}×${sprite.frameHeight} · ${clip.name} · local ${localFrame + 1}/${clip.frameCount} · sheet #${sheetFrame} · ${fps} fps · ${scale}×`,
    [
      sampleMeta.name,
      sprite.frameWidth,
      sprite.frameHeight,
      clip.name,
      clip.frameCount,
      localFrame,
      sheetFrame,
      fps,
      scale,
    ],
  );

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.brand}>Pixel Fish Lab</Text>
          <Text style={styles.sub}>
            Samples × resolutions · Idle / Swim / Turn · nearest-neighbor
          </Text>
        </View>

        <View style={styles.stage}>
          <View style={styles.water}>
            <SpritePlayer
              key={`${sample}-${resolution}`}
              sprite={sprite}
              sheetFrame={sheetFrame}
              scale={scale}
            />
          </View>
          <Text style={styles.hint}>
            {sampleMeta.description} · canvas {sprite.frameWidth}×{sprite.frameHeight} · sheet{" "}
            {sprite.frameWidth * sprite.frameCount}×{sprite.frameHeight}
          </Text>
        </View>

        <View style={styles.controls}>
          <LabControls
            sample={sample}
            onSampleChange={onSampleChange}
            resolution={resolution}
            onResolutionChange={onResolutionChange}
            animation={animation}
            onAnimationChange={onAnimationChange}
            fps={fps}
            onFpsChange={setFps}
            scale={scale}
            onScaleChange={setScale}
            playing={playing}
            onPlayPause={() => setPlaying((p) => !p)}
            onRestart={() => {
              restart();
              setPlaying(true);
            }}
            frameLabel={frameLabel}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#e7f3f1",
  },
  scroll: {
    paddingBottom: 32,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 4,
  },
  brand: {
    fontSize: 28,
    fontWeight: "700",
    color: "#143032",
    letterSpacing: -0.5,
  },
  sub: {
    fontSize: 14,
    color: "#4a6a6c",
  },
  stage: {
    alignItems: "center",
    paddingVertical: 20,
    gap: 12,
  },
  water: {
    width: "100%",
    maxWidth: 720,
    minHeight: 280,
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    overflow: "visible",
    backgroundColor: "#7eb8c4",
    borderBottomWidth: 3,
    borderBottomColor: "#5a9aaa",
  },
  hint: {
    fontSize: 12,
    color: "#5a787a",
    textAlign: "center",
    paddingHorizontal: 16,
  },
  controls: {
    paddingHorizontal: 20,
    alignItems: "center",
  },
});
