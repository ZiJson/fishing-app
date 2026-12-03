import type { AnimationClip, FishSprite } from "@/types/entities";

/**
 * Sprite sheet: assets/fish.png
 * Layout: single row, 15 frames × 48×24 px = 720×24
 *
 * Frame map:
 *   0–3   Idle  (4)
 *   4–9   Swim  (6)
 *   10–14 Turn  (5)  right → SE → front → SW → left
 */

export const FRAME_WIDTH = 48;
export const FRAME_HEIGHT = 24;
export const SHEET_FRAME_COUNT = 15;

export const fictionalFishSprite: FishSprite = {
  id: "fictional-teal-fish",
  sheet: require("../../assets/fish.png"),
  frameWidth: FRAME_WIDTH,
  frameHeight: FRAME_HEIGHT,
  frameCount: SHEET_FRAME_COUNT,
};

export const idleClip: AnimationClip = {
  id: "idle",
  name: "Idle",
  startFrame: 0,
  frameCount: 4,
  fps: 8,
  loop: true,
};

export const swimClip: AnimationClip = {
  id: "swim",
  name: "Swim",
  startFrame: 4,
  frameCount: 6,
  /** ~100ms/frame ≈ 10 fps (spec starting point) */
  fps: 10,
  loop: true,
};

export const turnClip: AnimationClip = {
  id: "turn",
  name: "Turn",
  startFrame: 10,
  frameCount: 5,
  fps: 8,
  loop: false,
  // Example of future per-frame timing hook (even durations for now)
  frameDuration: [120, 120, 140, 120, 120],
};

export const clipsById: Record<string, AnimationClip> = {
  idle: idleClip,
  swim: swimClip,
  turn: turnClip,
};

export const LAB_FPS_OPTIONS = [6, 8, 10, 12] as const;
export const LAB_SCALE_OPTIONS = [4, 6, 8, 12] as const;
