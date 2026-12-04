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

/** Named clip on a sprite sheet (indices into the sheet). */
export type AnimationClip = {
  id: string;
  name: string;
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
  loop: boolean;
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

export type LabAnimationName = "idle" | "swim" | "turn";

/** Facing for lab display. Sheets are authored facing right; left = scaleX flip. */
export type LabFacing = "left" | "right";

/**
 * Playback selection: single clip or a named chain of clips.
 * Chains play each clip once (respecting loop only on the final clip).
 */
export type LabPlaybackId =
  | LabAnimationName
  | "turn-swim"
  | "idle-swim"
  | "swim-turn-swim";

export type AnimationChain = {
  id: LabPlaybackId;
  name: string;
  /** Ordered clip ids from clipsById */
  clipIds: LabAnimationName[];
  /**
   * After a turn clip finishes, flip facing so the next right-facing swim/idle
   * continues in the direction the turn ended.
   */
  flipFacingAfterTurn?: boolean;
};

/**
 * Lab sample id = assets/<id>/ folder name.
 * Populated dynamically via scripts/generate-sample-catalog.py (Metro-safe requires).
 */
export type LabSampleId = string;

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
  /** Short chip label for the lab sample row */
  chipLabel: string;
  name: string;
  description: string;
  sprites: Record<LabResolutionId, FishSprite>;
};
