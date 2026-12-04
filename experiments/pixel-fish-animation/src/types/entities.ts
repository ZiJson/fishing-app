/**
 * Lightweight domain concepts for the pixel-fish pipeline.
 * Per-action sheets: idle-sheet / swim-sheet / turn-sheet under assets/<sample>/<res>/.
 * Each sheet packs ≥2 pose sub-variants as contiguous frame ranges.
 */

/** One action sheet asset: PNG strip + frame geometry. */
export type ActionSheet = {
  id: string;
  /** require(...) module id for the sheet image */
  sheet: number;
  frameWidth: number;
  frameHeight: number;
  /** total frames left-to-right on this sheet */
  frameCount: number;
};

/** @deprecated Prefer ActionSheet — kept alias for older naming. */
export type FishSprite = ActionSheet;

/** Stance loops continuously; action plays once then returns to stance. */
export type ClipKind = 'stance' | 'action';

export type MouthBehavior = 'closed' | 'open-close';

export type ActionKind = 'idle' | 'swim' | 'turn';

/** Named clip on an action sheet (indices into that sheet). */
export type AnimationClip = {
  id: string;
  name: string;
  kind: ClipKind;
  /** Which action sheet this clip reads from */
  action: ActionKind;
  /** inclusive start frame index on that sheet */
  startFrame: number;
  /** number of frames in this clip */
  frameCount: number;
  fps: number;
  frameDuration?: number[];
  loop: boolean;
  /**
   * Local index of the shared rest / neutral pose (default 0).
   * All clips/variants author this frame to the same body pose for handoffs.
   */
  neutralLocalFrame?: number;
  flipFacingOnComplete?: boolean;
  mouth?: MouthBehavior;
};

export type FishEntity = {
  id: string;
  spriteId: string;
  animationId: string;
  scale: number;
  facing: 'left' | 'right';
};

export type AquariumEntity = {
  id: string;
  fishIds: string[];
  width: number;
  height: number;
};

export type LabFacing = 'left' | 'right';

export type LabStanceId = 'idle' | 'swim';

export type LabActionId = 'turn';

/** Pose sub-variant ids packed on per-action sheets */
export type IdleVariantId = 'idle1' | 'idle2' | 'idle3';
export type SwimVariantId = 'swim1' | 'swim2';
export type TurnVariantId = 'turn1' | 'turn2';
export type PoseVariantId = IdleVariantId | SwimVariantId | TurnVariantId;

export type LabSampleId = 'bass-ai' | 'trout-ai' | 'shark-ai';

export type LabResolutionId = '32x16' | '48x24' | '64x32' | '96x48';

export type LabResolution = {
  id: LabResolutionId;
  frameWidth: number;
  frameHeight: number;
  label: string;
};

export type SampleActionSheets = {
  idle: ActionSheet;
  swim: ActionSheet;
  turn: ActionSheet;
};

/** Catalog entry: one AI sample with per-action sheets per resolution. */
export type FishSample = {
  id: LabSampleId;
  name: string;
  description: string;
  sheets: Record<LabResolutionId, SampleActionSheets>;
};
