/**
 * Shared fish atlas generation / playback resolution.
 * Product aquarium generates a single atlas size (default 96×48) — not every lab res.
 *
 * Env (either works; server prefers FISH_ATLAS_RESOLUTION):
 *   FISH_ATLAS_RESOLUTION=96x48
 *   EXPO_PUBLIC_FISH_ATLAS_RESOLUTION=96x48
 */

export const FISH_ATLAS_RESOLUTIONS = ['32x16', '48x24', '64x32', '96x48'] as const;

export type FishAtlasResolutionId = (typeof FISH_ATLAS_RESOLUTIONS)[number];

/** Default product atlas size — do not emit other resolutions unless config changes. */
export const DEFAULT_FISH_ATLAS_RESOLUTION: FishAtlasResolutionId = '96x48';

export const FISH_ATLAS_SAMPLES = ['bass-ai', 'trout-ai', 'snakehead-ai'] as const;
export type FishAtlasSampleId = (typeof FISH_ATLAS_SAMPLES)[number];

export function parseFishAtlasResolution(
  raw: string | undefined | null
): FishAtlasResolutionId | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase().replace(/×/g, 'x');
  return (FISH_ATLAS_RESOLUTIONS as readonly string[]).includes(normalized)
    ? (normalized as FishAtlasResolutionId)
    : null;
}

/**
 * Resolution used by backend generation and client playback.
 * Reads FISH_ATLAS_RESOLUTION first (server), then EXPO_PUBLIC_FISH_ATLAS_RESOLUTION.
 */
export function getFishAtlasResolution(): FishAtlasResolutionId {
  const fromServer =
    typeof process !== 'undefined' && typeof process.env?.FISH_ATLAS_RESOLUTION === 'string'
      ? process.env.FISH_ATLAS_RESOLUTION
      : undefined;
  const fromPublic =
    typeof process !== 'undefined' &&
    typeof process.env?.EXPO_PUBLIC_FISH_ATLAS_RESOLUTION === 'string'
      ? process.env.EXPO_PUBLIC_FISH_ATLAS_RESOLUTION
      : undefined;

  return (
    parseFishAtlasResolution(fromServer) ??
    parseFishAtlasResolution(fromPublic) ??
    DEFAULT_FISH_ATLAS_RESOLUTION
  );
}

export function parseResolutionSize(id: FishAtlasResolutionId): {
  frameWidth: number;
  frameHeight: number;
} {
  const [w, h] = id.split('x').map((n) => Number(n));
  return { frameWidth: w, frameHeight: h };
}
