import { parseAsepriteJson } from '@/lib/aseprite';
import type { AsepriteJson } from '@/types/aseprite';
import type {
  ActionKind,
  FishAtlas,
  FishSample,
  IdleVariantId,
  LabActionId,
  LabResolution,
  LabResolutionId,
  LabSampleId,
  LabStanceId,
  PoseTagDef,
  PoseTagId,
  SwimVariantId,
  TurnVariantId,
} from '@/types/entities';

/**
 * Aseprite atlas catalog — one fish.png + fish.json per sample/resolution.
 *
 * Layout (meta.frameTags / pack-aseprite-atlas.py):
 *   idle1  frames 0–3   (4, mouth closed)
 *   idle2  frames 4–9   (6, mouth open-close)
 *   idle3  frames 10–13 (4, fin flick closed)
 *   swim1  frames 14–19 (6, cruise)
 *   swim2  frames 20–25 (6, deep wag)
 *   turn1  frames 26–30 (5, standard)
 *   turn2  frames 31–35 (5, banked)
 *
 * Local frame 0 of every tag = shared neutral rest for handoffs.
 * Read tags in fish.json → meta.frameTags (no code dig required).
 * Written by generate-ai-fish-sheets.py (or optional pack-aseprite from AI raw).
 * Per-action *-sheet.png are not used at runtime and are not kept in assets.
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
export const DEFAULT_TAG: PoseTagId = 'swim1';

function atlas(
  id: string,
  source: number,
  json: AsepriteJson,
  frameWidth: number,
  frameHeight: number
): FishAtlas {
  return {
    id,
    source,
    sheet: parseAsepriteJson(json),
    frameWidth,
    frameHeight,
  };
}

function atlasesFor(
  sample: LabSampleId,
  entries: Record<LabResolutionId, { source: number; json: AsepriteJson; fw: number; fh: number }>
): Record<LabResolutionId, FishAtlas> {
  const out = {} as Record<LabResolutionId, FishAtlas>;
  for (const res of Object.keys(entries) as LabResolutionId[]) {
    const e = entries[res];
    out[res] = atlas(`${sample}-${res}`, e.source, e.json, e.fw, e.fh);
  }
  return out;
}

const bassAtlases = atlasesFor('bass-ai', {
  '32x16': {
    source: require('../../assets/bass-ai/32x16/fish.png'),
    json: require('../../assets/bass-ai/32x16/fish.json'),
    fw: 32,
    fh: 16,
  },
  '48x24': {
    source: require('../../assets/bass-ai/48x24/fish.png'),
    json: require('../../assets/bass-ai/48x24/fish.json'),
    fw: 48,
    fh: 24,
  },
  '64x32': {
    source: require('../../assets/bass-ai/64x32/fish.png'),
    json: require('../../assets/bass-ai/64x32/fish.json'),
    fw: 64,
    fh: 32,
  },
  '96x48': {
    source: require('../../assets/bass-ai/96x48/fish.png'),
    json: require('../../assets/bass-ai/96x48/fish.json'),
    fw: 96,
    fh: 48,
  },
});

const troutAtlases = atlasesFor('trout-ai', {
  '32x16': {
    source: require('../../assets/trout-ai/32x16/fish.png'),
    json: require('../../assets/trout-ai/32x16/fish.json'),
    fw: 32,
    fh: 16,
  },
  '48x24': {
    source: require('../../assets/trout-ai/48x24/fish.png'),
    json: require('../../assets/trout-ai/48x24/fish.json'),
    fw: 48,
    fh: 24,
  },
  '64x32': {
    source: require('../../assets/trout-ai/64x32/fish.png'),
    json: require('../../assets/trout-ai/64x32/fish.json'),
    fw: 64,
    fh: 32,
  },
  '96x48': {
    source: require('../../assets/trout-ai/96x48/fish.png'),
    json: require('../../assets/trout-ai/96x48/fish.json'),
    fw: 96,
    fh: 48,
  },
});

const sharkAtlases = atlasesFor('shark-ai', {
  '32x16': {
    source: require('../../assets/shark-ai/32x16/fish.png'),
    json: require('../../assets/shark-ai/32x16/fish.json'),
    fw: 32,
    fh: 16,
  },
  '48x24': {
    source: require('../../assets/shark-ai/48x24/fish.png'),
    json: require('../../assets/shark-ai/48x24/fish.json'),
    fw: 48,
    fh: 24,
  },
  '64x32': {
    source: require('../../assets/shark-ai/64x32/fish.png'),
    json: require('../../assets/shark-ai/64x32/fish.json'),
    fw: 64,
    fh: 32,
  },
  '96x48': {
    source: require('../../assets/shark-ai/96x48/fish.png'),
    json: require('../../assets/shark-ai/96x48/fish.json'),
    fw: 96,
    fh: 48,
  },
});

export const fishSamples: FishSample[] = [
  {
    id: 'bass-ai',
    name: 'Bass AI (Grok)',
    description: '大嘴黑鱸 — Aseprite atlas (idle/swim/turn tags)',
    atlases: bassAtlases,
  },
  {
    id: 'trout-ai',
    name: 'Trout AI (Grok)',
    description: 'Rainbow trout — Aseprite atlas',
    atlases: troutAtlases,
  },
  {
    id: 'shark-ai',
    name: 'Shark AI (Grok)',
    description: 'Reef shark — Aseprite atlas',
    atlases: sharkAtlases,
  },
];

export const samplesById: Record<LabSampleId, FishSample> = {
  'bass-ai': fishSamples[0],
  'trout-ai': fishSamples[1],
  'shark-ai': fishSamples[2],
};

export const IDLE_TAGS: PoseTagDef[] = [
  {
    id: 'idle1',
    action: 'idle',
    name: 'Idle 1',
    label: 'Closed',
    kind: 'stance',
    mouth: 'closed',
    loopMode: 'loop',
  },
  {
    id: 'idle2',
    action: 'idle',
    name: 'Idle 2',
    label: 'Mouth',
    kind: 'stance',
    mouth: 'open-close',
    loopMode: 'loop',
  },
  {
    id: 'idle3',
    action: 'idle',
    name: 'Idle 3',
    label: 'Fins',
    kind: 'stance',
    mouth: 'closed',
    loopMode: 'loop',
  },
];

export const SWIM_TAGS: PoseTagDef[] = [
  {
    id: 'swim1',
    action: 'swim',
    name: 'Swim 1',
    label: 'Cruise',
    kind: 'stance',
    loopMode: 'loop',
  },
  {
    id: 'swim2',
    action: 'swim',
    name: 'Swim 2',
    label: 'Deep wag',
    kind: 'stance',
    loopMode: 'loop',
  },
];

export const TURN_TAGS: PoseTagDef[] = [
  {
    id: 'turn1',
    action: 'turn',
    name: 'Turn 1',
    label: 'Standard',
    kind: 'action',
    loopMode: 'once',
    flipFacingOnComplete: true,
  },
  {
    id: 'turn2',
    action: 'turn',
    name: 'Turn 2',
    label: 'Banked',
    kind: 'action',
    loopMode: 'once',
    flipFacingOnComplete: true,
  },
];

export const ALL_TAGS: PoseTagDef[] = [...IDLE_TAGS, ...SWIM_TAGS, ...TURN_TAGS];

export function tagsForAction(action: ActionKind): PoseTagDef[] {
  switch (action) {
    case 'idle':
      return IDLE_TAGS;
    case 'swim':
      return SWIM_TAGS;
    case 'turn':
      return TURN_TAGS;
  }
}

export function getTagDef(id: PoseTagId): PoseTagDef {
  return ALL_TAGS.find((t) => t.id === id) ?? SWIM_TAGS[0];
}

function pickRandomFrom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function pickRandomIdleTag(): IdleVariantId {
  return pickRandomFrom(IDLE_TAGS).id as IdleVariantId;
}

export function pickRandomSwimTag(): SwimVariantId {
  return pickRandomFrom(SWIM_TAGS).id as SwimVariantId;
}

export function pickRandomTurnTag(): TurnVariantId {
  return pickRandomFrom(TURN_TAGS).id as TurnVariantId;
}

/** @deprecated aliases */
export const IDLE_VARIANTS = IDLE_TAGS;
export const SWIM_VARIANTS = SWIM_TAGS;
export const TURN_VARIANTS = TURN_TAGS;
export const pickRandomIdleVariant = pickRandomIdleTag;
export const pickRandomSwimVariant = pickRandomSwimTag;
export const pickRandomTurnVariant = pickRandomTurnTag;

export const LAB_STANCES: { id: LabStanceId; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'swim', label: 'Swim' },
];

export const LAB_ACTIONS: { id: LabActionId; label: string }[] = [{ id: 'turn', label: 'Turn' }];

export const LAB_FPS_OPTIONS = [6, 8, 10, 12] as const;
export const LAB_SCALE_OPTIONS = [4, 6, 8, 12] as const;
export const LAB_LOOP_MODES = ['loop', 'once', 'ping-pong'] as const;
export const LAB_SPEED_OPTIONS = [0.5, 1, 1.5, 2] as const;

export function getAtlas(sampleId: LabSampleId, resolutionId: LabResolutionId): FishAtlas {
  return samplesById[sampleId].atlases[resolutionId];
}

export function stanceTag(
  stanceId: LabStanceId,
  idle: IdleVariantId = 'idle1',
  swim: SwimVariantId = 'swim1'
): PoseTagId {
  return stanceId === 'idle' ? idle : swim;
}

export function actionTag(_actionId: LabActionId, turn: TurnVariantId = 'turn1'): PoseTagId {
  return turn;
}
