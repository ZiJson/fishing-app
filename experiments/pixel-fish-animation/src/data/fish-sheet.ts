import type {
  AnimationChain,
  AnimationClip,
  FishSample,
  FishSprite,
  LabPlaybackId,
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
 *
 * Facing left/right is a player-side scaleX flip (sheets authored facing right).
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

/** Single-clip + combo playback options for the lab UI. */
export const LAB_PLAYBACK: AnimationChain[] = [
  { id: "idle", name: "Idle", clipIds: ["idle"] },
  { id: "swim", name: "Swim", clipIds: ["swim"] },
  { id: "turn", name: "Turn", clipIds: ["turn"] },
  {
    id: "turn-swim",
    name: "Turn → Swim",
    clipIds: ["turn", "swim"],
    flipFacingAfterTurn: true,
  },
  {
    id: "idle-swim",
    name: "Idle → Swim",
    clipIds: ["idle", "swim"],
  },
  {
    id: "swim-turn-swim",
    name: "Swim → Turn → Swim",
    clipIds: ["swim", "turn", "swim"],
    flipFacingAfterTurn: true,
  },
];

export const playbackById: Record<LabPlaybackId, AnimationChain> = {
  idle: LAB_PLAYBACK[0],
  swim: LAB_PLAYBACK[1],
  turn: LAB_PLAYBACK[2],
  "turn-swim": LAB_PLAYBACK[3],
  "idle-swim": LAB_PLAYBACK[4],
  "swim-turn-swim": LAB_PLAYBACK[5],
};

export const LAB_FPS_OPTIONS = [6, 8, 10, 12] as const;
export const LAB_SCALE_OPTIONS = [4, 6, 8, 12] as const;

export function getSprite(sampleId: LabSampleId, resolutionId: LabResolutionId): FishSprite {
  return samplesById[sampleId].sprites[resolutionId];
}

/** Resolve a playback selection into concrete clips (non-final clips force loop=false). */
export function resolvePlaybackClips(playbackId: LabPlaybackId): AnimationClip[] {
  const chain = playbackById[playbackId];
  return chain.clipIds.map((id, i) => {
    const base = clipsById[id];
    const isLast = i === chain.clipIds.length - 1;
    if (isLast) return base;
    // Mid-chain clips always play once so the sequence advances.
    return { ...base, loop: false };
  });
}
