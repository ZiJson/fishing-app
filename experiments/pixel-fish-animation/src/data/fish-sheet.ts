import type {
  ActionKind,
  ActionSheet,
  AnimationClip,
  FishSample,
  IdleVariantId,
  LabActionId,
  LabResolution,
  LabResolutionId,
  LabSampleId,
  LabStanceId,
  PoseVariantId,
  SampleActionSheets,
  SwimVariantId,
  TurnVariantId,
} from '@/types/entities';

/**
 * Per-action sheets under assets/<sample>/<W>x<H>/{idle,swim,turn}-sheet.png
 *
 * Every action packs ≥2 pose sub-variants (frame ranges, local frame 0 = neutral):
 *
 * idle-sheet.png (14 frames)
 *   idle1  0–3   (4, mouth closed)
 *   idle2  4–9   (6, mouth open-close)
 *   idle3  10–13 (4, mouth closed fin flick)
 *
 * swim-sheet.png (12 frames)
 *   swim1  0–5   (6, cruise S-curve)
 *   swim2  6–11  (6, deep / aggressive wag)
 *
 * turn-sheet.png (10 frames)
 *   turn1  0–4   (5, standard SE→front→SW)
 *   turn2  5–9   (5, banked / tight roll)
 */

export const SHARED_NEUTRAL_LOCAL_FRAME = 0;

export const LAB_RESOLUTIONS: LabResolution[] = [
  { id: '32x16', frameWidth: 32, frameHeight: 16, label: '32×16' },
  { id: '48x24', frameWidth: 48, frameHeight: 24, label: '48×24' },
  { id: '64x32', frameWidth: 64, frameHeight: 32, label: '64×32' },
  { id: '96x48', frameWidth: 96, frameHeight: 48, label: '96×48' },
];

export const DEFAULT_RESOLUTION: LabResolutionId = '48x24';
export const DEFAULT_SAMPLE: LabSampleId = 'bass-ai';
export const DEFAULT_STANCE: LabStanceId = 'swim';

const IDLE_SHEET_FRAMES = 14;
const SWIM_SHEET_FRAMES = 12;
const TURN_SHEET_FRAMES = 10;

function sheet(
  id: string,
  img: number,
  frameWidth: number,
  frameHeight: number,
  frameCount: number
): ActionSheet {
  return { id, sheet: img, frameWidth, frameHeight, frameCount };
}

function sheetsFor(
  sample: LabSampleId,
  res: LabResolutionId,
  fw: number,
  fh: number,
  idle: number,
  swim: number,
  turn: number
): SampleActionSheets {
  return {
    idle: sheet(`${sample}-${res}-idle`, idle, fw, fh, IDLE_SHEET_FRAMES),
    swim: sheet(`${sample}-${res}-swim`, swim, fw, fh, SWIM_SHEET_FRAMES),
    turn: sheet(`${sample}-${res}-turn`, turn, fw, fh, TURN_SHEET_FRAMES),
  };
}

const bassAiSheets: Record<LabResolutionId, SampleActionSheets> = {
  '32x16': sheetsFor(
    'bass-ai',
    '32x16',
    32,
    16,
    require('../../assets/bass-ai/32x16/idle-sheet.png'),
    require('../../assets/bass-ai/32x16/swim-sheet.png'),
    require('../../assets/bass-ai/32x16/turn-sheet.png')
  ),
  '48x24': sheetsFor(
    'bass-ai',
    '48x24',
    48,
    24,
    require('../../assets/bass-ai/48x24/idle-sheet.png'),
    require('../../assets/bass-ai/48x24/swim-sheet.png'),
    require('../../assets/bass-ai/48x24/turn-sheet.png')
  ),
  '64x32': sheetsFor(
    'bass-ai',
    '64x32',
    64,
    32,
    require('../../assets/bass-ai/64x32/idle-sheet.png'),
    require('../../assets/bass-ai/64x32/swim-sheet.png'),
    require('../../assets/bass-ai/64x32/turn-sheet.png')
  ),
  '96x48': sheetsFor(
    'bass-ai',
    '96x48',
    96,
    48,
    require('../../assets/bass-ai/96x48/idle-sheet.png'),
    require('../../assets/bass-ai/96x48/swim-sheet.png'),
    require('../../assets/bass-ai/96x48/turn-sheet.png')
  ),
};

const troutAiSheets: Record<LabResolutionId, SampleActionSheets> = {
  '32x16': sheetsFor(
    'trout-ai',
    '32x16',
    32,
    16,
    require('../../assets/trout-ai/32x16/idle-sheet.png'),
    require('../../assets/trout-ai/32x16/swim-sheet.png'),
    require('../../assets/trout-ai/32x16/turn-sheet.png')
  ),
  '48x24': sheetsFor(
    'trout-ai',
    '48x24',
    48,
    24,
    require('../../assets/trout-ai/48x24/idle-sheet.png'),
    require('../../assets/trout-ai/48x24/swim-sheet.png'),
    require('../../assets/trout-ai/48x24/turn-sheet.png')
  ),
  '64x32': sheetsFor(
    'trout-ai',
    '64x32',
    64,
    32,
    require('../../assets/trout-ai/64x32/idle-sheet.png'),
    require('../../assets/trout-ai/64x32/swim-sheet.png'),
    require('../../assets/trout-ai/64x32/turn-sheet.png')
  ),
  '96x48': sheetsFor(
    'trout-ai',
    '96x48',
    96,
    48,
    require('../../assets/trout-ai/96x48/idle-sheet.png'),
    require('../../assets/trout-ai/96x48/swim-sheet.png'),
    require('../../assets/trout-ai/96x48/turn-sheet.png')
  ),
};

const sharkAiSheets: Record<LabResolutionId, SampleActionSheets> = {
  '32x16': sheetsFor(
    'shark-ai',
    '32x16',
    32,
    16,
    require('../../assets/shark-ai/32x16/idle-sheet.png'),
    require('../../assets/shark-ai/32x16/swim-sheet.png'),
    require('../../assets/shark-ai/32x16/turn-sheet.png')
  ),
  '48x24': sheetsFor(
    'shark-ai',
    '48x24',
    48,
    24,
    require('../../assets/shark-ai/48x24/idle-sheet.png'),
    require('../../assets/shark-ai/48x24/swim-sheet.png'),
    require('../../assets/shark-ai/48x24/turn-sheet.png')
  ),
  '64x32': sheetsFor(
    'shark-ai',
    '64x32',
    64,
    32,
    require('../../assets/shark-ai/64x32/idle-sheet.png'),
    require('../../assets/shark-ai/64x32/swim-sheet.png'),
    require('../../assets/shark-ai/64x32/turn-sheet.png')
  ),
  '96x48': sheetsFor(
    'shark-ai',
    '96x48',
    96,
    48,
    require('../../assets/shark-ai/96x48/idle-sheet.png'),
    require('../../assets/shark-ai/96x48/swim-sheet.png'),
    require('../../assets/shark-ai/96x48/turn-sheet.png')
  ),
};

export const fishSamples: FishSample[] = [
  {
    id: 'bass-ai',
    name: 'Bass AI (Grok)',
    description: '大嘴黑鱸 — per-action AI sheets (≥2 pose variants each)',
    sheets: bassAiSheets,
  },
  {
    id: 'trout-ai',
    name: 'Trout AI (Grok)',
    description: 'Rainbow trout — per-action AI sheets (≥2 pose variants each)',
    sheets: troutAiSheets,
  },
  {
    id: 'shark-ai',
    name: 'Shark AI (Grok)',
    description: 'Reef shark — per-action AI sheets (≥2 pose variants each)',
    sheets: sharkAiSheets,
  },
];

export const samplesById: Record<LabSampleId, FishSample> = {
  'bass-ai': fishSamples[0],
  'trout-ai': fishSamples[1],
  'shark-ai': fishSamples[2],
};

export type PoseVariantDef = {
  id: PoseVariantId;
  action: ActionKind;
  startFrame: number;
  frameCount: number;
  name: string;
  label: string;
  mouth?: 'closed' | 'open-close';
  kind: 'stance' | 'action';
  fps: number;
  loop: boolean;
  frameDuration?: number[];
  flipFacingOnComplete?: boolean;
};

/** Idle variants on idle-sheet.png */
export const IDLE_VARIANTS: PoseVariantDef[] = [
  {
    id: 'idle1',
    action: 'idle',
    startFrame: 0,
    frameCount: 4,
    mouth: 'closed',
    name: 'Idle 1',
    label: 'Closed',
    kind: 'stance',
    fps: 8,
    loop: true,
  },
  {
    id: 'idle2',
    action: 'idle',
    startFrame: 4,
    frameCount: 6,
    mouth: 'open-close',
    name: 'Idle 2',
    label: 'Mouth',
    kind: 'stance',
    fps: 8,
    loop: true,
  },
  {
    id: 'idle3',
    action: 'idle',
    startFrame: 10,
    frameCount: 4,
    mouth: 'closed',
    name: 'Idle 3',
    label: 'Fins',
    kind: 'stance',
    fps: 8,
    loop: true,
  },
];

/** Swim variants on swim-sheet.png */
export const SWIM_VARIANTS: PoseVariantDef[] = [
  {
    id: 'swim1',
    action: 'swim',
    startFrame: 0,
    frameCount: 6,
    name: 'Swim 1',
    label: 'Cruise',
    kind: 'stance',
    fps: 10,
    loop: true,
  },
  {
    id: 'swim2',
    action: 'swim',
    startFrame: 6,
    frameCount: 6,
    name: 'Swim 2',
    label: 'Deep wag',
    kind: 'stance',
    fps: 12,
    loop: true,
  },
];

/** Turn variants on turn-sheet.png */
export const TURN_VARIANTS: PoseVariantDef[] = [
  {
    id: 'turn1',
    action: 'turn',
    startFrame: 0,
    frameCount: 5,
    name: 'Turn 1',
    label: 'Standard',
    kind: 'action',
    fps: 8,
    loop: false,
    frameDuration: [120, 120, 140, 120, 120],
    flipFacingOnComplete: true,
  },
  {
    id: 'turn2',
    action: 'turn',
    startFrame: 5,
    frameCount: 5,
    name: 'Turn 2',
    label: 'Banked',
    kind: 'action',
    fps: 9,
    loop: false,
    frameDuration: [100, 110, 130, 110, 100],
    flipFacingOnComplete: true,
  },
];

export function variantsForAction(action: ActionKind): PoseVariantDef[] {
  switch (action) {
    case 'idle':
      return IDLE_VARIANTS;
    case 'swim':
      return SWIM_VARIANTS;
    case 'turn':
      return TURN_VARIANTS;
  }
}

function pickRandomFrom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function pickRandomIdleVariant(): IdleVariantId {
  return pickRandomFrom(IDLE_VARIANTS).id as IdleVariantId;
}

export function pickRandomSwimVariant(): SwimVariantId {
  return pickRandomFrom(SWIM_VARIANTS).id as SwimVariantId;
}

export function pickRandomTurnVariant(): TurnVariantId {
  return pickRandomFrom(TURN_VARIANTS).id as TurnVariantId;
}

export function getPoseVariantDef(id: PoseVariantId): PoseVariantDef {
  const all = [...IDLE_VARIANTS, ...SWIM_VARIANTS, ...TURN_VARIANTS];
  return all.find((v) => v.id === id) ?? SWIM_VARIANTS[0];
}

export function getVariantClip(variantId: PoseVariantId): AnimationClip {
  const v = getPoseVariantDef(variantId);
  return {
    id: v.id,
    name: v.name,
    kind: v.kind,
    action: v.action,
    startFrame: v.startFrame,
    frameCount: v.frameCount,
    fps: v.fps,
    loop: v.loop,
    frameDuration: v.frameDuration,
    neutralLocalFrame: SHARED_NEUTRAL_LOCAL_FRAME,
    flipFacingOnComplete: v.flipFacingOnComplete,
    mouth: v.mouth,
  };
}

/** @deprecated use getVariantClip('idle1'|…) */
export function getIdleVariantClip(variantId: IdleVariantId): AnimationClip {
  return getVariantClip(variantId);
}

export const clipsById: Record<string, AnimationClip> = Object.fromEntries(
  [...IDLE_VARIANTS, ...SWIM_VARIANTS, ...TURN_VARIANTS].map((v) => [v.id, getVariantClip(v.id)])
);

export const LAB_STANCES: { id: LabStanceId; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'swim', label: 'Swim' },
];

export const LAB_ACTIONS: { id: LabActionId; label: string }[] = [{ id: 'turn', label: 'Turn' }];

export const LAB_FPS_OPTIONS = [6, 8, 10, 12] as const;
export const LAB_SCALE_OPTIONS = [4, 6, 8, 12] as const;

export function getActionSheet(
  sampleId: LabSampleId,
  resolutionId: LabResolutionId,
  action: ActionKind
): ActionSheet {
  return samplesById[sampleId].sheets[resolutionId][action];
}

/** @deprecated Use getActionSheet + clip.action */
export function getSprite(sampleId: LabSampleId, resolutionId: LabResolutionId): ActionSheet {
  return getActionSheet(sampleId, resolutionId, 'swim');
}

export function getStanceClip(
  stanceId: LabStanceId,
  idleVariant: IdleVariantId = 'idle1',
  swimVariant: SwimVariantId = 'swim1'
): AnimationClip {
  if (stanceId === 'idle') return getVariantClip(idleVariant);
  return getVariantClip(swimVariant);
}

export function getActionClip(
  actionId: LabActionId,
  turnVariant: TurnVariantId = 'turn1'
): AnimationClip {
  if (actionId === 'turn') return getVariantClip(turnVariant);
  return getVariantClip(turnVariant);
}

export function defaultVariantForStance(stanceId: LabStanceId): PoseVariantId {
  return stanceId === 'idle' ? 'idle1' : 'swim1';
}
