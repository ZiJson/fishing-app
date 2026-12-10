import type { FishAtlasResolutionId, FishAtlasSampleId } from '@/config/fish-atlas';
import {
  DEFAULT_FISH_ATLAS_RESOLUTION,
  getFishAtlasResolution,
  parseResolutionSize,
} from '@/config/fish-atlas';
import { parseAsepriteJson } from '@/lib/aseprite';
import type { AquariumResident } from '@/data/types';
import type { AsepriteJson, AsepriteSheet, LoopMode } from '@/types/aseprite';

/** Paths relative to `src/assets/` for an already-generated atlas. */
export type AtlasAssetPaths = {
  /** e.g. `fish-atlases/bass-ai/96x48` */
  dir: string;
  /** e.g. `fish-atlases/bass-ai/96x48/fish.png` */
  png: string;
  /** e.g. `fish-atlases/bass-ai/96x48/fish.json` */
  json: string;
};

/**
 * Resolve on-disk / bundle paths for a generated atlas.
 * Aquarium playback loads these via Metro `require` — never re-calls generate.
 */
export function atlasAssetPaths(
  sampleId: FishAtlasSampleId,
  resolutionId: FishAtlasResolutionId
): AtlasAssetPaths {
  const dir = `fish-atlases/${sampleId}/${resolutionId}`;
  return {
    dir,
    png: `${dir}/fish.png`,
    json: `${dir}/fish.json`,
  };
}

export type PoseTagId = 'idle1' | 'idle2' | 'swim1' | 'swim2' | 'turn1' | 'turn2';
export type IdleVariantId = 'idle1' | 'idle2';
export type SwimVariantId = 'swim1' | 'swim2';
export type TurnVariantId = 'turn1' | 'turn2';
export type LabStanceId = 'idle' | 'swim';
export type LabActionId = 'turn';

export type FishAtlas = {
  id: string;
  sampleId: FishAtlasSampleId;
  resolutionId: FishAtlasResolutionId;
  source: number;
  sheet: AsepriteSheet;
  frameWidth: number;
  frameHeight: number;
};

export type PoseTagDef = {
  id: PoseTagId;
  action: 'idle' | 'swim' | 'turn';
  name: string;
  label: string;
  kind: 'stance' | 'action';
  loopMode: LoopMode;
  flipFacingOnComplete?: boolean;
};

export const SHARED_NEUTRAL_LOCAL_FRAME = 0;

/**
 * Product catalog ships only the configured resolution (default 96×48).
 * Lab still keeps multi-res under experiments/ for playground use.
 */
const atlasJsonBySample: Record<FishAtlasSampleId, AsepriteJson> = {
  'bass-ai': require('../assets/fish-atlases/bass-ai/96x48/fish.json') as AsepriteJson,
  'trout-ai': require('../assets/fish-atlases/trout-ai/96x48/fish.json') as AsepriteJson,
  'snakehead-ai': require('../assets/fish-atlases/snakehead-ai/96x48/fish.json') as AsepriteJson,
};

const atlasPngBySample: Record<FishAtlasSampleId, number> = {
  'bass-ai': require('../assets/fish-atlases/bass-ai/96x48/fish.png'),
  'trout-ai': require('../assets/fish-atlases/trout-ai/96x48/fish.png'),
  'snakehead-ai': require('../assets/fish-atlases/snakehead-ai/96x48/fish.png'),
};

function buildAtlas(sampleId: FishAtlasSampleId, resolutionId: FishAtlasResolutionId): FishAtlas {
  const { frameWidth, frameHeight } = parseResolutionSize(resolutionId);
  // Bundled product assets are 96×48 only; other config values still report size metadata.
  const json = atlasJsonBySample[sampleId];
  return {
    id: `${sampleId}-${resolutionId}`,
    sampleId,
    resolutionId,
    source: atlasPngBySample[sampleId],
    sheet: parseAsepriteJson(json),
    frameWidth: json.meta.frameWidth ?? frameWidth,
    frameHeight: json.meta.frameHeight ?? frameHeight,
  };
}

const PRODUCT_RESOLUTION = DEFAULT_FISH_ATLAS_RESOLUTION;

const atlases: Record<FishAtlasSampleId, FishAtlas> = {
  'bass-ai': buildAtlas('bass-ai', PRODUCT_RESOLUTION),
  'trout-ai': buildAtlas('trout-ai', PRODUCT_RESOLUTION),
  'snakehead-ai': buildAtlas('snakehead-ai', PRODUCT_RESOLUTION),
};

export function getProductAtlas(
  sampleId: FishAtlasSampleId,
  resolutionId: FishAtlasResolutionId = getFishAtlasResolution()
): FishAtlas {
  const base = atlases[sampleId];
  if (!base) {
    throw new Error(`No bundled atlas for sample ${sampleId}`);
  }
  if (resolutionId === base.resolutionId) {
    return base;
  }
  // Product ships 96×48 only; still return that sheet when resolution metadata differs.
  return { ...base, id: `${sampleId}-${resolutionId}`, resolutionId };
}

/**
 * Aquarium open path: load the resident's already-generated atlas from the
 * local catalog (`src/assets/fish-atlases/<sample>/<WxH>/fish.{png,json}`).
 * Does **not** hit `/api/generate-fish-animation`.
 */
export function loadResidentAtlas(resident: Pick<AquariumResident, 'sampleId' | 'resolution'>): {
  atlas: FishAtlas;
  paths: AtlasAssetPaths;
} {
  const paths = atlasAssetPaths(resident.sampleId, resident.resolution);
  return {
    atlas: getProductAtlas(resident.sampleId, resident.resolution),
    paths,
  };
}

export const IDLE_TAGS: PoseTagDef[] = [
  {
    id: 'idle1',
    action: 'idle',
    name: 'Idle 1',
    label: 'Closed',
    kind: 'stance',
    loopMode: 'loop',
  },
  {
    id: 'idle2',
    action: 'idle',
    name: 'Idle 2',
    label: 'Mouth cycle',
    kind: 'stance',
    loopMode: 'loop',
  },
];

export const SWIM_TAGS: PoseTagDef[] = [
  {
    id: 'swim1',
    action: 'swim',
    name: 'Swim 1',
    label: 'Small cruise',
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

/** Display scale for product tank (96×48 base). */
export function aquariumFishScale(
  resolutionId: FishAtlasResolutionId = getFishAtlasResolution()
): number {
  switch (resolutionId) {
    case '96x48':
      return 2.5;
    case '64x32':
      return 3.5;
    case '48x24':
      return 4.5;
    case '32x16':
      return 6;
    default:
      return 2.5;
  }
}
