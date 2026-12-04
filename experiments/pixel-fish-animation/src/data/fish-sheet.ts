import type {
  AnimationClip,
  FishSample,
  FishSprite,
  LabResolution,
  LabResolutionId,
  LabSampleId,
} from "@/types/entities";

/**
 * Shared clip map for every sample × resolution sheet.
 * Layout: single row, 15 frames
 *   0–3   Idle  (4)
 *   4–9   Swim  (6)
 *   10–14 Turn  (5)  right → SE → front → SW → left
 */

export const SHEET_FRAME_COUNT = 15;

export const LAB_RESOLUTIONS: LabResolution[] = [
  { id: "32x16", frameWidth: 32, frameHeight: 16, label: "32×16" },
  { id: "48x24", frameWidth: 48, frameHeight: 24, label: "48×24" },
  { id: "64x32", frameWidth: 64, frameHeight: 32, label: "64×32" },
  { id: "96x48", frameWidth: 96, frameHeight: 48, label: "96×48" },
];

export const DEFAULT_RESOLUTION: LabResolutionId = "48x24";
export const DEFAULT_SAMPLE: LabSampleId = "teal";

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
];

export const samplesById: Record<LabSampleId, FishSample> = {
  teal: fishSamples[0],
  bass: fishSamples[1],
  "bass-ai": fishSamples[2],
};

/** @deprecated Prefer samplesById + resolution; kept for older imports. */
export const fictionalFishSprite = tealSprites["48x24"];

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
  frameDuration: [120, 120, 140, 120, 120],
};

export const clipsById: Record<string, AnimationClip> = {
  idle: idleClip,
  swim: swimClip,
  turn: turnClip,
};

export const LAB_FPS_OPTIONS = [6, 8, 10, 12] as const;
export const LAB_SCALE_OPTIONS = [4, 6, 8, 12] as const;

export function getSprite(sampleId: LabSampleId, resolutionId: LabResolutionId): FishSprite {
  return samplesById[sampleId].sprites[resolutionId];
}
