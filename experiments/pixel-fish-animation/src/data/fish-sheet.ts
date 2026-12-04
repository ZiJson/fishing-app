import type {
  ActionSheet,
  AnimationClip,
  FishSample,
  IdleVariantId,
  LabActionId,
  LabResolution,
  LabResolutionId,
  LabSampleId,
  LabStanceId,
  SampleActionSheets,
} from '@/types/entities';

/**
 * Per-action sheets under assets/<sample>/<W>x<H>/{idle,swim,turn}-sheet.png
 *
 * Idle sheet packs variants:
 *   idle1 0–3  (4, mouth closed)
 *   idle2 4–9  (6, mouth open-close)
 *   idle3 10–13 (4, mouth closed)
 * Swim sheet: 6 frames · Turn sheet: 5 frames
 * Neutral: every clip/variant local frame 0 = shared rest pose.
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
const SWIM_SHEET_FRAMES = 6;
const TURN_SHEET_FRAMES = 5;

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
    description: '大嘴黑鱸 — per-action AI sheets',
    sheets: bassAiSheets,
  },
  {
    id: 'trout-ai',
    name: 'Trout AI (Grok)',
    description: 'Rainbow trout — per-action AI sheets',
    sheets: troutAiSheets,
  },
  {
    id: 'shark-ai',
    name: 'Shark AI (Grok)',
    description: 'Reef shark — per-action AI sheets',
    sheets: sharkAiSheets,
  },
];

export const samplesById: Record<LabSampleId, FishSample> = {
  'bass-ai': fishSamples[0],
  'trout-ai': fishSamples[1],
  'shark-ai': fishSamples[2],
};

/** Idle variants on idle-sheet.png */
export const IDLE_VARIANTS: {
  id: IdleVariantId;
  startFrame: number;
  frameCount: number;
  mouth: 'closed' | 'open-close';
  name: string;
}[] = [
  { id: 'idle1', startFrame: 0, frameCount: 4, mouth: 'closed', name: 'Idle 1' },
  { id: 'idle2', startFrame: 4, frameCount: 6, mouth: 'open-close', name: 'Idle 2' },
  { id: 'idle3', startFrame: 10, frameCount: 4, mouth: 'closed', name: 'Idle 3' },
];

export function pickRandomIdleVariant(): IdleVariantId {
  const i = Math.floor(Math.random() * IDLE_VARIANTS.length);
  return IDLE_VARIANTS[i].id;
}

export function getIdleVariantClip(variantId: IdleVariantId): AnimationClip {
  const v = IDLE_VARIANTS.find((x) => x.id === variantId) ?? IDLE_VARIANTS[0];
  return {
    id: v.id,
    name: v.name,
    kind: 'stance',
    action: 'idle',
    startFrame: v.startFrame,
    frameCount: v.frameCount,
    fps: 8,
    loop: true,
    neutralLocalFrame: SHARED_NEUTRAL_LOCAL_FRAME,
    mouth: v.mouth,
  };
}

export const swimClip: AnimationClip = {
  id: 'swim',
  name: 'Swim',
  kind: 'stance',
  action: 'swim',
  startFrame: 0,
  frameCount: SWIM_SHEET_FRAMES,
  fps: 10,
  loop: true,
  neutralLocalFrame: SHARED_NEUTRAL_LOCAL_FRAME,
};

export const turnClip: AnimationClip = {
  id: 'turn',
  name: 'Turn',
  kind: 'action',
  action: 'turn',
  startFrame: 0,
  frameCount: TURN_SHEET_FRAMES,
  fps: 8,
  loop: false,
  frameDuration: [120, 120, 140, 120, 120],
  neutralLocalFrame: SHARED_NEUTRAL_LOCAL_FRAME,
  flipFacingOnComplete: true,
};

export const clipsById: Record<string, AnimationClip> = {
  idle1: getIdleVariantClip('idle1'),
  idle2: getIdleVariantClip('idle2'),
  idle3: getIdleVariantClip('idle3'),
  swim: swimClip,
  turn: turnClip,
};

export const LAB_STANCES: { id: LabStanceId; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'swim', label: 'Swim' },
];

export const LAB_ACTIONS: { id: LabActionId; clip: AnimationClip }[] = [
  { id: 'turn', clip: turnClip },
];

export const LAB_FPS_OPTIONS = [6, 8, 10, 12] as const;
export const LAB_SCALE_OPTIONS = [4, 6, 8, 12] as const;

export function getActionSheet(
  sampleId: LabSampleId,
  resolutionId: LabResolutionId,
  action: 'idle' | 'swim' | 'turn'
): ActionSheet {
  return samplesById[sampleId].sheets[resolutionId][action];
}

/** @deprecated Use getActionSheet + clip.action */
export function getSprite(sampleId: LabSampleId, resolutionId: LabResolutionId): ActionSheet {
  return getActionSheet(sampleId, resolutionId, 'swim');
}

export function getStanceClip(
  stanceId: LabStanceId,
  idleVariant: IdleVariantId = 'idle1'
): AnimationClip {
  if (stanceId === 'idle') return getIdleVariantClip(idleVariant);
  return swimClip;
}

export function getActionClip(actionId: LabActionId): AnimationClip {
  return clipsById[actionId];
}
