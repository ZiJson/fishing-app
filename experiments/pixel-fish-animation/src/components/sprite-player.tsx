import { Image } from "expo-image";
import { Platform, StyleSheet, View } from "react-native";

import type { FishSprite, LabFacing } from "@/types/entities";

type Props = {
  sprite: FishSprite;
  /** Absolute frame index on the sheet (0-based). */
  sheetFrame: number;
  scale: number;
  /** Sheets are authored facing right; left mirrors via scaleX (keeps NN crisp). */
  facing?: LabFacing;
};

/**
 * Clips one frame from a horizontal strip via overflow + translateX.
 * Nearest-neighbor: web uses CSS image-rendering; native keeps integer scale
 * and avoids blurry resize filters where the platform allows.
 * Facing left flips the viewport with scaleX: -1 (no second sheet required).
 */
export function SpritePlayer({ sprite, sheetFrame, scale, facing = "right" }: Props) {
  const frame = Math.max(0, Math.min(sheetFrame, sprite.frameCount - 1));
  const viewW = sprite.frameWidth * scale;
  const viewH = sprite.frameHeight * scale;
  const sheetW = sprite.frameWidth * sprite.frameCount * scale;
  const sheetH = sprite.frameHeight * scale;
  const flip = facing === "left";

  const webPixelStyle =
    Platform.OS === "web"
      ? ({ imageRendering: "pixelated" } as Record<string, string>)
      : undefined;

  return (
    <View
      style={[
        styles.flipWrap,
        { width: viewW, height: viewH },
        flip ? styles.flipLeft : null,
      ]}
    >
      <View style={[styles.viewport, { width: viewW, height: viewH }]}>
        <Image
          source={sprite.sheet}
          style={[
            styles.sheet,
            {
              width: sheetW,
              height: sheetH,
              transform: [{ translateX: -frame * viewW }],
            },
            webPixelStyle,
          ]}
          contentFit="fill"
          // Avoid fade that softens the first paint
          transition={0}
          // Android: prefer sharper resize path when scaling up
          {...(Platform.OS === "android" ? { recyclingKey: `frame-${frame}` } : {})}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flipWrap: {
    // scaleX flip is applied here so overflow clipping stays axis-aligned
  },
  flipLeft: {
    transform: [{ scaleX: -1 }],
  },
  viewport: {
    overflow: "hidden",
    backgroundColor: "transparent",
  },
  sheet: {
    position: "absolute",
    left: 0,
    top: 0,
  },
});
