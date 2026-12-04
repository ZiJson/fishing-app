import { useCallback, useEffect, useRef, useState } from "react";

import type { AnimationClip } from "@/types/entities";

type Options = {
  clip: AnimationClip;
  /** Lab override; when set, replaces clip.fps (frameDuration ignored under override). */
  fpsOverride?: number;
  playing: boolean;
  /** Fires once when a non-looping clip reaches its last frame. */
  onComplete?: (clip: AnimationClip) => void;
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

/**
 * Advances local frame index for a single clip.
 * Supports loop, restart, optional frameDuration, and onComplete for actions.
 */
export function useSpriteAnimation({ clip, fpsOverride, playing, onComplete }: Options) {
  const [localFrame, setLocalFrame] = useState(0);
  const localRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const clearTimer = useCallback(() => {
    if (timerRef.current != null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const restart = useCallback(() => {
    clearTimer();
    completedRef.current = false;
    localRef.current = 0;
    setLocalFrame(0);
  }, [clearTimer]);

  useEffect(() => {
    completedRef.current = false;
    localRef.current = 0;
    setLocalFrame(0);
  }, [clip.id]);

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
    isComplete: !clip.loop && completedRef.current,
  };
}
