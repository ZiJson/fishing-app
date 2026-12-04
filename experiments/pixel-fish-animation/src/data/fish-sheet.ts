import type {
  AnimationClip,
  FishSample,
  FishSprite,
  LabActionId,
  LabResolution,
  LabResolutionId,
  LabSampleId,
  LabStanceId,
} from "@/types/entities";

/**
 * Shared clip map for every sample × resolution sheet.
 * Layout: single row, 15 frames
 *   0–3   Idle  (4)  — stance
 *   4–9   Swim  (6)  — stance
 *   10–14 Turn  (5)  — action  right → SE → front → SW → left
 *
 * Stance (常駐) loops; Action (一般) plays once then returns to stance.
 * Facing left/right is a player-side scaleX flip (sheets authored facing right).
 *
 * Neutral handoff: every clip's local frame 0 (neutralLocalFrame) is the shared
 * rest pose (same body as sheet frame 0 / idle0). Lab waits for that frame before
 * stance↔stance or starting an action so Swim→Turn is never mid-wag. Turn's last
 * frame is the exit rest (facing left); flipFacingOnComplete then matches stance.
 */

/** Sheet index of the shared rest pose (idle0). Authored into every clip's local 0. */
export const SHARED_NEUTRAL_SHEET_FRAME = 0;

export const SHEET_FRAME_COUNT = 15;

export const LAB_RESOLUTIONS: LabResolution[] = [
  { id: "32x16", frameWidth: 32, frameHeight: 16, label: "32×16" },
  { id: "48x24", frameWidth: 48, frameHeight: 24, label: "48×24" },
  { id: "64x32", frameWidth: 64, frameHeight: 32, label: "64×32" },
  { id: "96x48", frameWidth: 96, frameHeight: 48, label: "96×48" },
];

export const DEFAULT_RESOLUTION: LabResolutionId = "48x24";
export const DEFAULT_SAMPLE: LabSampleId = "teal";
export const DEFAULT_STANCE: LabStanceId = "idle";

function sprite(
  id: string,
  sheet: number,
  frameWidth: number,
  frameHeight: number,
): FishSprite {
  return {
    id,
    sheet,
    frameWidth,
    frameHeight,
    frameCount: SHEET_FRAME_COUNT,
  };
}

const tealSprites: Record<LabResolutionId, FishSprite> = {
  "32x16": sprite("teal-32x16", require("../../assets/teal/fish-32x16.png"), 32, 16),
  "48x24": sprite("teal-48x24", require("../../assets/teal/fish-48x24.png"), 48, 24),
  "64x32": sprite("teal-64x32", require("../../assets/teal/fish-64x32.png"), 64, 32),
  "96x48": sprite("teal-96x48", require("../../assets/teal/fish-96x48.png"), 96, 48),
};

const bassSprites: Record<LabResolutionId, FishSprite> = {
  "32x16": sprite("bass-32x16", require("../../assets/bass/fish-32x16.png"), 32, 16),
  "48x24": sprite("bass-48x24", require("../../assets/bass/fish-48x24.png"), 48, 24),
  "64x32": sprite("bass-64x32", require("../../assets/bass/fish-64x32.png"), 64, 32),
  "96x48": sprite("bass-96x48", require("../../assets/bass/fish-96x48.png"), 96, 48),
};

const bassAiSprites: Record<LabResolutionId, FishSprite> = {
  "32x16": sprite("bass-ai-32x16", require("../../assets/bass-ai/fish-32x16.png"), 32, 16),
  "48x24": sprite("bass-ai-48x24", require("../../assets/bass-ai/fish-48x24.png"), 48, 24),
  "64x32": sprite("bass-ai-64x32", require("../../assets/bass-ai/fish-64x32.png"), 64, 32),
  "96x48": sprite("bass-ai-96x48", require("../../assets/bass-ai/fish-96x48.png"), 96, 48),
};

const troutAiSprites: Record<LabResolutionId, FishSprite> = {
  "32x16": sprite("trout-ai-32x16", require("../../assets/trout-ai/fish-32x16.png"), 32, 16),
  "48x24": sprite("trout-ai-48x24", require("../../assets/trout-ai/fish-48x24.png"), 48, 24),
  "64x32": sprite("trout-ai-64x32", require("../../assets/trout-ai/fish-64x32.png"), 64, 32),
  "96x48": sprite("trout-ai-96x48", require("../../assets/trout-ai/fish-96x48.png"), 96, 48),
};

export const fishSamples: FishSample[] = [
  {
    id: "teal",
    name: "Teal (placeholder)",
    description: "Original fictional fish — simple teal body",
    sprites: tealSprites,
  },
  {
    id: "bass",
    name: "Largemouth bass",
    description: "大嘴黑鱸 — mottling, big jaw, dual dorsal",
    sprites: bassSprites,
  },
  {
    id: "bass-ai",
    name: "Bass AI (Grok)",
    description: "大嘴黑鱸 — grok-imagine-image-2.0 pixel art sheets",
    sprites: bassAiSprites,
  },
  {
    id: "trout-ai",
    name: "Trout AI (Grok)",
    description: "Rainbow trout — grok-imagine-image-2.0 pixel art sheets",
    sprites: troutAiSprites,
  },
];

export const samplesById: Record<LabSampleId, FishSample> = {
  teal: fishSamples[0],
  bass: fishSamples[1],
  "bass-ai": fishSamples[2],
  "trout-ai": fishSamples[3],
};

/** @deprecated Prefer samplesById + resolution; kept for older imports. */
export const fictionalFishSprite = tealSprites["48x24"];

export const idleClip: AnimationClip = {
  id: "idle",
  name: "Idle",
  kind: "stance",
  startFrame: 0,
  frameCount: 4,
  fps: 8,
  loop: true,
  /** Rest pose — shared with swim0 / turn0 */
  neutralLocalFrame: 0,
};

export const swimClip: AnimationClip = {
  id: "swim",
  name: "Swim",
  kind: "stance",
  startFrame: 4,
  frameCount: 6,
  /** ~100ms/frame ≈ 10 fps (spec starting point) */
  fps: 10,
  loop: true,
  /** swim0 (and swim5 when AI-authored) = shared rest — handoff waits here */
  neutralLocalFrame: 0,
};

export const turnClip: AnimationClip = {
  id: "turn",
  name: "Turn",
  kind: "action",
  startFrame: 10,
  frameCount: 5,
  fps: 8,
  loop: false,
  frameDuration: [120, 120, 140, 120, 120],
  /** turn0 = entry rest (right); last frame = exit rest (left) */
  neutralLocalFrame: 0,
  flipFacingOnComplete: true,
};

export const clipsById: Record<string, AnimationClip> = {
  idle: idleClip,
  swim: swimClip,
  turn: turnClip,
};

/** Stance registry — add new looping poses here. */
export const LAB_STANCES: { id: LabStanceId; clip: AnimationClip }[] = [
  { id: "idle", clip: idleClip },
  { id: "swim", clip: swimClip },
];

/** Action registry — add one-shot poses (feed/surface/…) here as sheets grow. */
export const LAB_ACTIONS: { id: LabActionId; clip: AnimationClip }[] = [
  { id: "turn", clip: turnClip },
];

export const LAB_FPS_OPTIONS = [6, 8, 10, 12] as const;
export const LAB_SCALE_OPTIONS = [4, 6, 8, 12] as const;

export function getSprite(sampleId: LabSampleId, resolutionId: LabResolutionId): FishSprite {
  return samplesById[sampleId].sprites[resolutionId];
}

export function getStanceClip(stanceId: LabStanceId): AnimationClip {
  return clipsById[stanceId];
}

export function getActionClip(actionId: LabActionId): AnimationClip {
  return clipsById[actionId];
}
