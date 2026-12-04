import { useCallback, useEffect, useRef, useState } from "react";

import type { AnimationClip } from "@/types/entities";

type Options = {
  /** Ordered clips to play. Non-final clips always play once; final clip uses its loop flag. */
  clips: AnimationClip[];
  /** Lab override; when set, replaces clip.fps (frameDuration still ignored under override). */
  fpsOverride?: number;
  playing: boolean;
  /** Fires when advancing past a finished non-final clip (e.g. after turn in a chain). */
  onClipAdvance?: (finishedClip: AnimationClip, nextClip: AnimationClip) => void;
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
 * Advances local frame index across one or more clips (sequences).
 * Supports loop on the final clip, restart, and optional frameDuration.
 */
export function useSpriteAnimation({ clips, fpsOverride, playing, onClipAdvance }: Options) {
  const [clipIndex, setClipIndex] = useState(0);
  const [localFrame, setLocalFrame] = useState(0);
  const clipIndexRef = useRef(0);
  const localRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onAdvanceRef = useRef(onClipAdvance);
  onAdvanceRef.current = onClipAdvance;

  const activeClip = clips[Math.min(clipIndex, clips.length - 1)] ?? clips[0];
  const clipsKey = clips.map((c) => c.id).join(">");

  const clearTimer = useCallback(() => {
    if (timerRef.current != null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const restart = useCallback(() => {
    clearTimer();
    clipIndexRef.current = 0;
    localRef.current = 0;
    setClipIndex(0);
    setLocalFrame(0);
  }, [clearTimer]);

  useEffect(() => {
    clipIndexRef.current = 0;
    localRef.current = 0;
    setClipIndex(0);
    setLocalFrame(0);
  }, [clipsKey]);

  useEffect(() => {
    clearTimer();
    if (!playing || clips.length === 0) return;

    const tick = () => {
      const ci = clipIndexRef.current;
      const clip = clips[ci];
      if (!clip) return;
      const isLast = ci >= clips.length - 1;
      const ms = frameMs(clip, localRef.current, fpsOverride);
      timerRef.current = setTimeout(() => {
        const next = localRef.current + 1;
        if (next >= clip.frameCount) {
          if (!isLast) {
            const nextClip = clips[ci + 1];
            onAdvanceRef.current?.(clip, nextClip);
            clipIndexRef.current = ci + 1;
            localRef.current = 0;
            setClipIndex(ci + 1);
            setLocalFrame(0);
            tick();
          } else if (clip.loop) {
            localRef.current = 0;
            setLocalFrame(0);
            tick();
          } else {
            localRef.current = clip.frameCount - 1;
            setLocalFrame(clip.frameCount - 1);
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
  }, [clips, clipsKey, fpsOverride, playing, clearTimer]);

  const sheetFrame = activeClip.startFrame + localFrame;

  return {
    clipIndex,
    activeClip,
    localFrame,
    sheetFrame,
    restart,
    isComplete:
      clipIndex >= clips.length - 1 &&
      !activeClip.loop &&
      localFrame >= activeClip.frameCount - 1 &&
      !playing,
  };
}
