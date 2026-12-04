import { Image } from 'expo-image';
import { Platform, StyleSheet, View } from 'react-native';

import type { ActionKind, ActionSheet, LabFacing, SampleActionSheets } from '@/types/entities';

type Props = {
  /** All three action sheets for the current sample/resolution — kept mounted to avoid flash. */
  sheets: SampleActionSheets;
  /** Which sheet is visible / drives clipping. */
  action: ActionKind;
  /** Absolute frame index on the *active* sheet (0-based). */
  sheetFrame: number;
  scale: number;
  /** Sheets are authored facing right; left mirrors via scaleX (keeps NN crisp). */
  facing?: LabFacing;
};

const ACTIONS: ActionKind[] = ['idle', 'swim', 'turn'];

/**
 * Clips one frame from a horizontal strip via overflow + translateX.
 *
 * Flash fix: idle / swim / turn sheet Images stay mounted permanently for the
 * current sample/resolution. Stance↔action only toggles opacity — no remount,
 * no Image source swap, no blank decode gap. Facing left uses outer scaleX: -1.
 *
 * Callers must NOT key this component on action/clip id (only sample+resolution).
 */
export function SpritePlayer({ sheets, action, sheetFrame, scale, facing = 'right' }: Props) {
  const active = sheets[action];
  const viewW = active.frameWidth * scale;
  const viewH = active.frameHeight * scale;
  const flip = facing === 'left';

  const webPixelStyle =
    Platform.OS === 'web' ? ({ imageRendering: 'pixelated' } as Record<string, string>) : undefined;

  return (
    <View style={[styles.flipWrap, { width: viewW, height: viewH }, flip ? styles.flipLeft : null]}>
      <View style={[styles.viewport, { width: viewW, height: viewH }]}>
        {ACTIONS.map((kind) => {
          const sheet: ActionSheet = sheets[kind];
          const isActive = kind === action;
          // Inactive layers sit on local neutral (0) so a handoff swap lands on the
          // shared rest pose already painted under the outgoing sheet.
          const frame = isActive ? Math.max(0, Math.min(sheetFrame, sheet.frameCount - 1)) : 0;
          const sheetW = sheet.frameWidth * sheet.frameCount * scale;
          const sheetH = sheet.frameHeight * scale;

          return (
            <Image
              key={kind}
              source={sheet.sheet}
              style={[
                styles.sheet,
                {
                  width: sheetW,
                  height: sheetH,
                  opacity: isActive ? 1 : 0,
                  zIndex: isActive ? 1 : 0,
                  transform: [{ translateX: -frame * viewW }],
                },
                webPixelStyle,
              ]}
              contentFit="fill"
              transition={0}
              // Keep decoded while hidden so opacity swaps stay instant.
              cachePolicy="memory-disk"
              {...(Platform.OS === 'android' && isActive
                ? { recyclingKey: `${kind}-${frame}` }
                : {})}
            />
          );
        })}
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
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
