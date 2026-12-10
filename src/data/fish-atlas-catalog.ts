import type { FishAtlasResolutionId } from '@/config/fish-atlas';
import { getFishAtlasResolution } from '@/config/fish-atlas';
import { readPersistedAtlasJson } from '@/data/aquarium-atlases';
import type { AquariumResident } from '@/data/types';
import { parseAsepriteJson } from '@/lib/aseprite';
import type { AsepriteSheet, LoopMode } from '@/types/aseprite';

export type PoseTagId = 'idle1' | 'idle2' | 'swim1' | 'swim2' | 'turn1' | 'turn2';
export type IdleVariantId = 'idle1' | 'idle2';
export type SwimVariantId = 'swim1' | 'swim2';
export type TurnVariantId = 'turn1' | 'turn2';
export type LabStanceId = 'idle' | 'swim';
export type LabActionId = 'turn';

export type FishAtlas = {
  id: string;
  sampleId: string;
  resolutionId: FishAtlasResolutionId;
  /** Local file URI (document directory) — not a Metro require id. */
  sourceUri: string;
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

/**
 * Aquarium open path: load the resident's already-generated atlas from
 * document-directory file URIs. Does **not** hit `/api/generate-fish-animation`.
 */
export async function loadResidentAtlas(
  resident: Pick<
    AquariumResident,
    'id' | 'sampleId' | 'resolution' | 'atlasPngUri' | 'atlasJsonUri'
  >
): Promise<FishAtlas> {
  if (!resident.atlasPngUri || !resident.atlasJsonUri) {
    throw new Error('此魚缸居民缺少已產生的 atlas 檔案路徑');
  }
  const json = await readPersistedAtlasJson(resident.atlasJsonUri);
  const sheet = parseAsepriteJson(json);
  return {
    id: resident.id,
    sampleId: resident.sampleId,
    resolutionId: resident.resolution,
    sourceUri: resident.atlasPngUri,
    sheet,
    frameWidth: sheet.frameWidth,
    frameHeight: sheet.frameHeight,
  };
}
