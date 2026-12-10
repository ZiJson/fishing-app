import {
  DEFAULT_FISH_ATLAS_RESOLUTION,
  FISH_ATLAS_SAMPLES,
  getFishAtlasResolution,
  parseFishAtlasResolution,
  parseResolutionSize,
  type FishAtlasResolutionId,
  type FishAtlasSampleId,
} from '@/config/fish-atlas';

export type GenerateFishAnimationInput = {
  catchId: string;
  species: string;
  /** Optional override; otherwise uses FISH_ATLAS_RESOLUTION / default 96x48. */
  resolution?: string;
};

export type GenerateFishAnimationResult = {
  catchId: string;
  species: string;
  sampleId: FishAtlasSampleId;
  resolution: FishAtlasResolutionId;
  frameWidth: number;
  frameHeight: number;
  /** Atlas is ready for client catalog playback (bundled product assets). */
  status: 'ready';
  cached: boolean;
  matchedAliases: string[];
  /**
   * Paths under `src/assets/` for the already-generated atlas.
   * Aquarium loads these locally; it must not call this generate endpoint again.
   */
  atlas: {
    dir: string;
    png: string;
    json: string;
  };
};

export type GenerateFishAnimationFailure = {
  code: 'bad_request' | 'unsupported_species' | 'unsupported_resolution';
  message: string;
};

export function isGenerateFishAnimationFailure(err: unknown): err is GenerateFishAnimationFailure {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    typeof (err as GenerateFishAnimationFailure).code === 'string' &&
    'message' in err &&
    typeof (err as GenerateFishAnimationFailure).message === 'string'
  );
}

type SpeciesRule = {
  sampleId: FishAtlasSampleId;
  aliases: string[];
};

const SPECIES_RULES: SpeciesRule[] = [
  {
    sampleId: 'bass-ai',
    aliases: [
      'bass',
      'largemouth',
      'largemouth bass',
      'black bass',
      '大口黑鱸',
      '大嘴黑鱸',
      '黑鱸',
      '鱸魚',
      '鲈',
      '鲈鱼',
    ],
  },
  {
    sampleId: 'trout-ai',
    aliases: ['trout', 'rainbow trout', '虹鱒', '虹鳟', '鱒魚', '鳟鱼', '櫻花鉤吻鮭', '樱花钩吻鲑'],
  },
  {
    sampleId: 'snakehead-ai',
    aliases: [
      'snakehead',
      'northern snakehead',
      'channa',
      '雷魚',
      '雷鱼',
      '黑魚',
      '黑鱼',
      '鱧',
      '鳢',
    ],
  },
];

function normalizeSpecies(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function resolveSpeciesSample(species: string): {
  sampleId: FishAtlasSampleId;
  matchedAliases: string[];
} | null {
  const normalized = normalizeSpecies(species);
  if (!normalized) return null;

  for (const rule of SPECIES_RULES) {
    for (const alias of rule.aliases) {
      const a = alias.toLowerCase();
      if (normalized === a || normalized.includes(a) || a.includes(normalized)) {
        return { sampleId: rule.sampleId, matchedAliases: [alias] };
      }
    }
  }

  // Direct sample id / preset key
  if ((FISH_ATLAS_SAMPLES as readonly string[]).includes(normalized)) {
    return { sampleId: normalized as FishAtlasSampleId, matchedAliases: [normalized] };
  }
  if (normalized === 'bass' || normalized.endsWith('-ai')) {
    const maybe = normalized.endsWith('-ai') ? normalized : `${normalized}-ai`;
    if ((FISH_ATLAS_SAMPLES as readonly string[]).includes(maybe)) {
      return { sampleId: maybe as FishAtlasSampleId, matchedAliases: [normalized] };
    }
  }

  return null;
}

/**
 * Resolve (generate) a single-resolution Aseprite atlas for a catch species.
 * Product path uses prebuilt lab atlases at the configured resolution only
 * (default 96×48) — does not emit 32/48/64 variants.
 */
export function generateFishAnimation(
  input: GenerateFishAnimationInput
): GenerateFishAnimationResult {
  const catchId = typeof input.catchId === 'string' ? input.catchId.trim() : '';
  const species = typeof input.species === 'string' ? input.species.trim() : '';

  if (!catchId) {
    throw {
      code: 'bad_request',
      message: 'catchId 必填。',
    } satisfies GenerateFishAnimationFailure;
  }
  if (!species) {
    throw {
      code: 'bad_request',
      message: 'species 必填。',
    } satisfies GenerateFishAnimationFailure;
  }

  const resolved = resolveSpeciesSample(species);
  if (!resolved) {
    throw {
      code: 'unsupported_species',
      message:
        '目前可加入魚缸的動畫魚種：bass / trout / snakehead（黑鱸、虹鱒、雷魚）。請確認紀錄上的魚種名稱。',
    } satisfies GenerateFishAnimationFailure;
  }

  const configured = getFishAtlasResolution();
  const requested = input.resolution ? parseFishAtlasResolution(input.resolution) : configured;

  if (input.resolution && !requested) {
    throw {
      code: 'unsupported_resolution',
      message: `不支援的解析度「${input.resolution}」。可用：32x16、48x24、64x32、96x48。`,
    } satisfies GenerateFishAnimationFailure;
  }

  // Product generation always uses project config (default 96×48), ignoring multi-res.
  const resolution = configured ?? requested ?? DEFAULT_FISH_ATLAS_RESOLUTION;
  const { frameWidth, frameHeight } = parseResolutionSize(resolution);
  const dir = `fish-atlases/${resolved.sampleId}/${resolution}`;

  return {
    catchId,
    species,
    sampleId: resolved.sampleId,
    resolution,
    frameWidth,
    frameHeight,
    status: 'ready',
    cached: true,
    matchedAliases: resolved.matchedAliases,
    atlas: {
      dir,
      png: `${dir}/fish.png`,
      json: `${dir}/fish.json`,
    },
  };
}
