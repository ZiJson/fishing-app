/**
 * Lightweight domain concepts for the pixel-fish pipeline.
 * Intentionally plain types — no Redux / Zustand / DB.
 * Future AI fish can drop in a new FishSprite + AnimationClip set.
 */

/** One visual asset: sheet + frame geometry. */
export type FishSprite = {
  id: string;
  /** require(...) or remote URI for the sheet image */
  sheet: number;
  frameWidth: number;
  frameHeight: number;
  /** total frames laid out left-to-right in a single row */
  frameCount: number;
};

/** Stance loops continuously; action plays once then returns to stance. */
export type ClipKind = "stance" | "action";

/** Named clip on a sprite sheet (indices into the sheet). */
export type AnimationClip = {
  id: string;
  name: string;
  kind: ClipKind;
  /** inclusive start frame index on the sheet */
  startFrame: number;
  /** number of frames in this clip */
  frameCount: number;
  /** default playback rate (frames per second) */
  fps: number;
  /**
   * Optional per-frame duration override (ms).
   * When set and length matches frameCount, wins over fps for that frame.
   */
  frameDuration?: number[];
  /** Stances loop; actions should set loop: false */
  loop: boolean;
  /**
   * Local index of the shared rest / neutral pose (default 0).
   * All clips should author this frame to the same body pose so stance↔stance
   * and stance↔action handoffs can wait here before switching (no mid-wag cuts).
   * Actions: first frame = entry neutral; last frame = exit neutral (Turn ends
   * facing the opposite side, then flipFacingOnComplete aligns with stance).
   */
  neutralLocalFrame?: number;
  /** Actions only: flip facing when the clip completes */
  flipFacingOnComplete?: boolean;
};

/** A fish instance using a sprite + current clip. */
export type FishEntity = {
  id: string;
  spriteId: string;
  animationId: string;
  /** display scale multiplier (integer preferred for crisp pixels) */
  scale: number;
  facing: "left" | "right";
};

/** Optional aquarium slot — reserved for later multi-fish scenes. */
export type AquariumEntity = {
  id: string;
  fishIds: string[];
  width: number;
  height: number;
};

/** Facing for lab display. Sheets are authored facing right; left = scaleX flip. */
export type LabFacing = "left" | "right";

/** Continuous poses the fish returns to (常駐). */
export type LabStanceId = "idle" | "swim";

/** One-shot poses (一般). Add new ids here as sheets gain poses. */
export type LabActionId = "turn";

export type LabSampleId = "teal" | "bass" | "bass-ai" | "trout-ai";

export type LabResolutionId = "32x16" | "48x24" | "64x32" | "96x48";

export type LabResolution = {
  id: LabResolutionId;
  frameWidth: number;
  frameHeight: number;
  label: string;
};

/** Catalog entry: one fish sample with a sprite sheet per resolution. */
export type FishSample = {
  id: LabSampleId;
  name: string;
  description: string;
  sprites: Record<LabResolutionId, FishSprite>;
};
