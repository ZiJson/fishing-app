/**
 * Lab domain types. Assets are Aseprite JSON + PNG atlases:
 *   assets/<sample>/<WxH>/fish.png + fish.json
 * Tags: idle1/2, swim1/2, turn1/2 (see meta.frameTags). No idle3.
 */

import type { AsepriteSheet, LabFacing, LoopMode } from '@/types/aseprite';

export type { LabFacing, LoopMode };

export type ClipKind = 'stance' | 'action';
export type MouthBehavior = 'closed' | 'open-close';
export type ActionKind = 'idle' | 'swim' | 'turn';

export type LabStanceId = 'idle' | 'swim';
export type LabActionId = 'turn';

export type IdleVariantId = 'idle1' | 'idle2';
export type SwimVariantId = 'swim1' | 'swim2';
export type TurnVariantId = 'turn1' | 'turn2';
export type PoseTagId = IdleVariantId | SwimVariantId | TurnVariantId;

export type LabSampleId = 'bass-ai' | 'trout-ai' | 'snakehead-ai';
export type LabResolutionId = '32x16' | '48x24' | '64x32' | '96x48';

export type LabResolution = {
  id: LabResolutionId;
  frameWidth: number;
  frameHeight: number;
  label: string;
};

/** One species × resolution atlas. */
export type FishAtlas = {
  id: string;
  source: number;
  sheet: AsepriteSheet;
  frameWidth: number;
  frameHeight: number;
};

export type FishSample = {
  id: LabSampleId;
  name: string;
  description: string;
  atlases: Record<LabResolutionId, FishAtlas>;
};

/** Pose tag metadata for UI (mirrors Aseprite frameTags). */
export type PoseTagDef = {
  id: PoseTagId;
  action: ActionKind;
  name: string;
  label: string;
  kind: ClipKind;
  mouth?: MouthBehavior;
  /** Default loop mode when used as stance/action. */
  loopMode: LoopMode;
  flipFacingOnComplete?: boolean;
};
