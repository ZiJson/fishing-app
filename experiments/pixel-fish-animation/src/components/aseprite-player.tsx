import { Image } from 'expo-image';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { absoluteFrameIndex, frameDurationMs, tagFrameCount } from '@/lib/aseprite';
import type { AsepriteSheet, LabFacing, LoopMode } from '@/types/aseprite';

export type AsepritePlayerHandle = {
  play: (tag?: string) => void;
  pause: () => void;
  resume: () => void;
  seekFrame: (localFrame: number) => void;
  seekTime: (ms: number) => void;
  getLocalFrame: () => number;
  getTag: () => string;
  isPlaying: () => boolean;
  isOnNeutral: () => boolean;
};

type Props = {
  /** require(...) module id for fish.png — single atlas, never swapped on tag change. */
  source: number;
  sheet: AsepriteSheet;
  /** Active frame tag (idle1 / swim2 / turn1 / …). */
  tag: string;
  playing?: boolean;
  loopMode?: LoopMode;
  /** Multiplier on JSON per-frame duration (2 = twice as fast). */
  speed?: number;
  /** When set, ignores JSON duration and uses fixed FPS. */
  fpsOverride?: number | null;
  scale: number;
  facing?: LabFacing;
  /**
   * When true, fire onNeutral once when localFrame hits neutralLocalFrame.
   * Used for stance/action handoffs (shared rest = local 0).
   */
  awaitNeutral?: boolean;
  neutralLocalFrame?: number;
  onNeutral?: (tag: string, localFrame: number) => void;
  onFrame?: (localFrame: number, tag: string) => void;
  /** Fires when a non-looping (or ping-pong once) tag finishes. */
  onComplete?: (tag: string) => void;
};

/**
 * Custom Aseprite-driven sprite player (no third-party sprite packages).
 * One atlas Image stays mounted — tag switches only change translateX (no flash).
 */
export const AsepritePlayer = forwardRef<AsepritePlayerHandle, Props>(function AsepritePlayer(
  {
    source,
    sheet,
    tag,
    playing: playingProp = true,
    loopMode = 'loop',
    speed = 1,
    fpsOverride = null,
    scale,
    facing = 'right',
    awaitNeutral = false,
    neutralLocalFrame = 0,
    onNeutral,
    onFrame,
    onComplete,
  },
  ref
) {
  const [localFrame, setLocalFrame] = useState(0);
  const [playing, setPlaying] = useState(playingProp);
  const localRef = useRef(0);
  const tagRef = useRef(tag);
  const dirRef = useRef<1 | -1>(1); // ping-pong direction
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const genRef = useRef(0); // invalidate in-flight timeouts on tag/mode changes
  const completedRef = useRef(false);
  const neutralFiredRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const onNeutralRef = useRef(onNeutral);
  const onFrameRef = useRef(onFrame);
  onCompleteRef.current = onComplete;
  onNeutralRef.current = onNeutral;
  onFrameRef.current = onFrame;

  const clearTimer = useCallback(() => {
    if (timerRef.current != null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const count = tagFrameCount(sheet, tag);
  const neutralIdx = Math.max(0, Math.min(neutralLocalFrame, Math.max(0, count - 1)));

  // Sync playing prop → internal state
  useEffect(() => {
    setPlaying(playingProp);
  }, [playingProp]);

  // Tag change: reset playhead to 0 (neutral), keep same Image mounted.
  useEffect(() => {
    clearTimer();
    genRef.current += 1;
    completedRef.current = false;
    neutralFiredRef.current = false;
    dirRef.current = 1;
    tagRef.current = tag;
    localRef.current = 0;
    setLocalFrame(0);
    onFrameRef.current?.(0, tag);
  }, [tag, clearTimer]);

  useEffect(() => {
    if (!awaitNeutral) neutralFiredRef.current = false;
  }, [awaitNeutral]);

  useEffect(() => {
    if (!awaitNeutral || neutralFiredRef.current) return;
    if (localFrame !== neutralIdx) return;
    neutralFiredRef.current = true;
    onNeutralRef.current?.(tag, localFrame);
  }, [awaitNeutral, localFrame, neutralIdx, tag]);

  useEffect(() => {
    clearTimer();
    if (!playing || count <= 0) return;
    const gen = genRef.current;

    const tick = () => {
      if (gen !== genRef.current) return;
      const abs = absoluteFrameIndex(sheet, tagRef.current, localRef.current);
      const ms = frameDurationMs(sheet, abs, { fpsOverride, speed });
      timerRef.current = setTimeout(() => {
        if (gen !== genRef.current) return;
        const tagName = tagRef.current;
        const n = tagFrameCount(sheet, tagName);
        if (n <= 0) return;

        if (loopMode === 'ping-pong') {
          let next = localRef.current + dirRef.current;
          if (next >= n) {
            dirRef.current = -1;
            next = Math.max(0, n - 2);
          } else if (next < 0) {
            dirRef.current = 1;
            next = Math.min(1, n - 1);
            // Completed one full ping-pong cycle ends like "once" only if loopMode were once;
            // ping-pong keeps going when loopMode === ping-pong.
          }
          localRef.current = next;
          setLocalFrame(next);
          onFrameRef.current?.(next, tagName);
          tick();
          return;
        }

        const next = localRef.current + 1;
        if (next >= n) {
          if (loopMode === 'loop') {
            localRef.current = 0;
            setLocalFrame(0);
            onFrameRef.current?.(0, tagName);
            tick();
          } else {
            localRef.current = n - 1;
            setLocalFrame(n - 1);
            if (!completedRef.current) {
              completedRef.current = true;
              onCompleteRef.current?.(tagName);
            }
          }
        } else {
          localRef.current = next;
          setLocalFrame(next);
          onFrameRef.current?.(next, tagName);
          tick();
        }
      }, ms);
    };

    tick();
    return clearTimer;
  }, [playing, tag, sheet, loopMode, fpsOverride, speed, count, clearTimer]);

  useImperativeHandle(
    ref,
    () => ({
      play: (nextTag?: string) => {
        if (nextTag && nextTag !== tagRef.current) {
          // Parent should also set tag prop; this seeks if same sheet tag already applied.
          tagRef.current = nextTag;
          localRef.current = 0;
          setLocalFrame(0);
          completedRef.current = false;
          neutralFiredRef.current = false;
          dirRef.current = 1;
        }
        setPlaying(true);
      },
      pause: () => setPlaying(false),
      resume: () => setPlaying(true),
      seekFrame: (lf: number) => {
        const n = tagFrameCount(sheet, tagRef.current);
        const clamped = Math.max(0, Math.min(lf, Math.max(0, n - 1)));
        localRef.current = clamped;
        setLocalFrame(clamped);
        completedRef.current = false;
        onFrameRef.current?.(clamped, tagRef.current);
      },
      seekTime: (ms: number) => {
        const tagName = tagRef.current;
        const t = sheet.tags[tagName];
        if (!t) return;
        let acc = 0;
        let local = 0;
        for (let i = t.from; i <= t.to; i++) {
          const d = frameDurationMs(sheet, i, { fpsOverride, speed });
          if (acc + d > ms) {
            local = i - t.from;
            break;
          }
          acc += d;
          local = i - t.from;
        }
        localRef.current = local;
        setLocalFrame(local);
        completedRef.current = false;
        onFrameRef.current?.(local, tagName);
      },
      getLocalFrame: () => localRef.current,
      getTag: () => tagRef.current,
      isPlaying: () => playing,
      isOnNeutral: () => localRef.current === neutralIdx,
    }),
    [sheet, fpsOverride, speed, playing, neutralIdx]
  );

  const abs = absoluteFrameIndex(sheet, tag, localFrame);
  const fr = sheet.frames[abs]?.frame ?? { x: 0, y: 0, w: sheet.frameWidth, h: sheet.frameHeight };
  const viewW = sheet.frameWidth * scale;
  const viewH = sheet.frameHeight * scale;
  const sheetW = sheet.sheetWidth * scale;
  const sheetH = sheet.sheetHeight * scale;
  const flip = facing === 'left';

  const webPixelStyle =
    Platform.OS === 'web' ? ({ imageRendering: 'pixelated' } as Record<string, string>) : undefined;

  return (
    <View style={[styles.flipWrap, { width: viewW, height: viewH }, flip ? styles.flipLeft : null]}>
      <View style={[styles.viewport, { width: viewW, height: viewH }]}>
        <Image
          source={source}
          style={[
            styles.sheet,
            {
              width: sheetW,
              height: sheetH,
              transform: [{ translateX: -fr.x * scale }, { translateY: -fr.y * scale }],
            },
            webPixelStyle,
          ]}
          contentFit="fill"
          transition={0}
          cachePolicy="memory-disk"
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  flipWrap: {},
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
