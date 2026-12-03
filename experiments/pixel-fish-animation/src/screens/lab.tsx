import { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LabControls } from "@/components/lab-controls";
import { SpritePlayer } from "@/components/sprite-player";
import { clipsById, fictionalFishSprite } from "@/data/fish-sheet";
import { useSpriteAnimation } from "@/hooks/use-sprite-animation";
import type { LabAnimationName } from "@/types/entities";

export function LabScreen() {
  const [animation, setAnimation] = useState<LabAnimationName>("swim");
  const [fps, setFps] = useState(10);
  const [scale, setScale] = useState(8);
  const [playing, setPlaying] = useState(true);

  const clip = clipsById[animation];

  const { localFrame, sheetFrame, restart } = useSpriteAnimation({
    clip,
    fpsOverride: fps,
    playing,
  });

  const onAnimationChange = useCallback((name: LabAnimationName) => {
    setAnimation(name);
    setPlaying(true);
  }, []);

  const frameLabel = useMemo(
    () =>
      `${clip.name} · local ${localFrame + 1}/${clip.frameCount} · sheet #${sheetFrame} · ${fps} fps · ${scale}×`,
    [clip.name, clip.frameCount, localFrame, sheetFrame, fps, scale],
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.brand}>Pixel Fish Lab</Text>
        <Text style={styles.sub}>Idle / Swim / Turn · nearest-neighbor playground</Text>
      </View>

      <View style={styles.stage}>
        <View style={styles.water}>
          <SpritePlayer sprite={fictionalFishSprite} sheetFrame={sheetFrame} scale={scale} />
        </View>
        <Text style={styles.hint}>48×24 canvas · body ~30×10 · sheet 720×24</Text>
      </View>

      <View style={styles.controls}>
        <LabControls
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#e7f3f1",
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
    paddingVertical: 28,
    gap: 12,
  },
  water: {
    width: "100%",
    maxWidth: 640,
    minHeight: 320,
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
  },
  controls: {
    flex: 1,
    paddingHorizontal: 20,
    paddingBottom: 24,
    alignItems: "center",
  },
});
