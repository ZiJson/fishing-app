import { useCallback, useEffect, useRef, useState } from 'react';

import type { AnimationClip } from '@/types/entities';

type Options = {
  clip: AnimationClip;
  /** Lab override; when set, replaces clip.fps (frameDuration ignored under override). */
  fpsOverride?: number;
  playing: boolean;
  /** Fires once when a non-looping clip reaches its last frame. */
  onComplete?: (clip: AnimationClip) => void;
  /**
   * When true, fire onNeutral once when localFrame hits the clip's neutralLocalFrame
   * (default 0). If already on neutral when this becomes true, fires immediately.
   */
  awaitNeutral?: boolean;
  onNeutral?: (clip: AnimationClip, localFrame: number) => void;
};

function frameMs(clip: AnimationClip, localIndex: number, fpsOverride?: number): number {
  // Lab FPS override always wins so the playground control is predictable.
  if (fpsOverride != null) {
    return 1000 / Math.max(fpsOverride, 1);
  }
  const durations = clip.frameDuration;
  if (durations && durations.length === clip.frameCount) {
    return durations[localIndex] ?? 1000 / clip.fps;
  }
  return 1000 / Math.max(clip.fps, 1);
}

function neutralIndex(clip: AnimationClip): number {
  const n = clip.neutralLocalFrame ?? 0;
  return Math.max(0, Math.min(n, clip.frameCount - 1));
}

/**
 * Advances local frame index for a single clip.
 * Supports loop, restart, optional frameDuration, onComplete for actions,
 * and awaitNeutral for smooth stance/action handoffs.
 */
export function useSpriteAnimation({
  clip,
  fpsOverride,
  playing,
  onComplete,
  awaitNeutral = false,
  onNeutral,
}: Options) {
  const [localFrame, setLocalFrame] = useState(0);
  const localRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completedRef = useRef(false);
  const neutralFiredRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const onNeutralRef = useRef(onNeutral);
  useEffect(() => {
    onCompleteRef.current = onComplete;
    onNeutralRef.current = onNeutral;
  }, [onComplete, onNeutral]);

  const clearTimer = useCallback(() => {
    if (timerRef.current != null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const restart = useCallback(() => {
    clearTimer();
    completedRef.current = false;
    neutralFiredRef.current = false;
    localRef.current = 0;
    setLocalFrame(0);
  }, [clearTimer]);

  useEffect(() => {
    completedRef.current = false;
    neutralFiredRef.current = false;
    localRef.current = 0;
    // Reset playhead when the active clip changes (intentional, not cascading sync).
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clip identity reset
    setLocalFrame(0);
  }, [clip.id]);

  // Reset neutral gate whenever awaitNeutral drops so the next request can fire.
  useEffect(() => {
    if (!awaitNeutral) {
      neutralFiredRef.current = false;
    }
  }, [awaitNeutral]);

  // Fire onNeutral when we sit on / land on the rest pose while awaiting handoff.
  useEffect(() => {
    if (!awaitNeutral || neutralFiredRef.current) return;
    if (localFrame !== neutralIndex(clip)) return;
    neutralFiredRef.current = true;
    onNeutralRef.current?.(clip, localFrame);
  }, [awaitNeutral, localFrame, clip]);

  useEffect(() => {
    clearTimer();
    if (!playing) return;

    const tick = () => {
      const ms = frameMs(clip, localRef.current, fpsOverride);
      timerRef.current = setTimeout(() => {
        const next = localRef.current + 1;
        if (next >= clip.frameCount) {
          if (clip.loop) {
            localRef.current = 0;
            setLocalFrame(0);
            tick();
          } else {
            localRef.current = clip.frameCount - 1;
            setLocalFrame(clip.frameCount - 1);
            if (!completedRef.current) {
              completedRef.current = true;
              onCompleteRef.current?.(clip);
            }
          }
        } else {
          localRef.current = next;
          setLocalFrame(next);
          tick();
        }
      }, ms);
    };

    tick();
    return clearTimer;
  }, [clip, fpsOverride, playing, clearTimer]);

  const sheetFrame = clip.startFrame + localFrame;

  return {
    localFrame,
    sheetFrame,
    restart,
    isOnNeutral: localFrame === neutralIndex(clip),
  };
}
