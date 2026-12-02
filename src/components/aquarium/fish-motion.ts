/** Deterministic helpers so each catch keeps a stable swim personality across mounts. */

export function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function unitFromHash(hash: number, salt: number): number {
  const mixed = (hash ^ Math.imul(salt, 0x9e3779b9)) >>> 0;
  return mixed / 0xffffffff;
}

export const FISH_SIZE_MIN = 56;
export const FISH_SIZE_MAX = 92;
/** Soft cap keeps the tank readable and the UI thread light. */
export const MAX_AQUARIUM_FISH = 16;

export type FishMotionProfile = {
  size: number;
  startXRatio: number;
  startYRatio: number;
  /** Horizontal speed in px/s */
  speed: number;
  /** Vertical drift amplitude in px */
  driftAmplitude: number;
  /** Vertical drift angular speed in rad/s */
  driftSpeed: number;
  phase: number;
  facingRight: boolean;
};

export function profileForCatch(id: string, index: number): FishMotionProfile {
  const hash = hashString(id);
  const size =
    FISH_SIZE_MIN +
    unitFromHash(hash, 1) * (FISH_SIZE_MAX - FISH_SIZE_MIN);
  const lane = (index % 5) / 5;
  return {
    size,
    startXRatio: 0.08 + unitFromHash(hash, 2) * 0.72,
    startYRatio: 0.12 + lane * 0.55 + unitFromHash(hash, 3) * 0.12,
    speed: 28 + unitFromHash(hash, 4) * 42,
    driftAmplitude: 6 + unitFromHash(hash, 5) * 14,
    driftSpeed: 0.45 + unitFromHash(hash, 6) * 0.85,
    phase: unitFromHash(hash, 7) * Math.PI * 2,
    facingRight: unitFromHash(hash, 8) > 0.5,
  };
}
