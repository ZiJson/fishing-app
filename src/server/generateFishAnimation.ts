import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';

import {
  DEFAULT_FISH_ATLAS_RESOLUTION,
  getFishAtlasGeneratorMode,
  getFishAtlasResolution,
  parseFishAtlasResolution,
  parseResolutionSize,
  type FishAtlasResolutionId,
} from '@/config/fish-atlas';
import type { AsepriteJson } from '@/types/aseprite';

export type GenerateFishAnimationInput = {
  catchId: string;
  species: string;
  /** Optional override; otherwise uses FISH_ATLAS_RESOLUTION / default 96x48. */
  resolution?: string;
};

export type GenerateFishAnimationResult = {
  catchId: string;
  species: string;
  sampleId: string;
  resolution: FishAtlasResolutionId;
  frameWidth: number;
  frameHeight: number;
  status: 'ready';
  /** false — produced in this request (on-demand). */
  cached: false;
  generator: 'lab' | 'procedural';
  matchedAliases: string[];
  /** PNG bytes as base64 (no data: prefix) for client FileSystem persistence. */
  pngBase64: string;
  /** Parsed Aseprite hash JSON for the generated atlas. */
  sheetJson: AsepriteJson;
  /** Server-side catch-scoped dir (gitignored) for optional GET. */
  serverAtlasDir: string;
};

export type GenerateFishAnimationFailure = {
  code:
    'bad_request' | 'unsupported_resolution' | 'missing_api_key' | 'generate_failed' | 'timeout';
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
  sampleId: string;
  speciesArg: string;
  aliases: string[];
};

const SPECIES_RULES: SpeciesRule[] = [
  {
    sampleId: 'bass-ai',
    speciesArg: 'bass',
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
    speciesArg: 'trout',
    aliases: ['trout', 'rainbow trout', '虹鱒', '虹鳟', '鱒魚', '鳟鱼', '櫻花鉤吻鮭', '樱花钩吻鲑'],
  },
  {
    sampleId: 'snakehead-ai',
    speciesArg: 'snakehead',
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

function slugify(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'fish'
  );
}

export function resolveSpeciesTarget(species: string): {
  sampleId: string;
  speciesArg: string;
  matchedAliases: string[];
} {
  const normalized = normalizeSpecies(species);
  for (const rule of SPECIES_RULES) {
    for (const alias of rule.aliases) {
      const a = alias.toLowerCase();
      if (normalized === a || normalized.includes(a) || a.includes(normalized)) {
        return {
          sampleId: rule.sampleId,
          speciesArg: rule.speciesArg,
          matchedAliases: [alias],
        };
      }
    }
  }
  // Free-form — lab script accepts any --species string.
  return {
    sampleId: `${slugify(species)}-ai`,
    speciesArg: species.trim(),
    matchedAliases: [species.trim()],
  };
}

function repoRoot(): string {
  // Expo API routes compile under project root; walk up from cwd if needed.
  return process.cwd();
}

function generatedAtlasRoot(): string {
  return path.join(repoRoot(), '.generated', 'atlases');
}

function runProcess(
  command: string,
  args: string[],
  opts: { cwd: string; env: NodeJS.ProcessEnv; timeoutMs: number }
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: opts.cwd,
      env: opts.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject({
        code: 'timeout',
        message: `魚動畫產生逾時（>${Math.round(opts.timeoutMs / 1000)}s）。`,
      } satisfies GenerateFishAnimationFailure);
    }, opts.timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject({
        code: 'generate_failed',
        message: `無法啟動產生程序：${err.message}`,
      } satisfies GenerateFishAnimationFailure);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }
      reject({
        code: 'generate_failed',
        message: `產生失敗（exit ${code}）：${(stderr || stdout).trim().slice(0, 800) || '未知錯誤'}`,
      } satisfies GenerateFishAnimationFailure);
    });
  });
}

/**
 * On-demand generate a single-resolution Aseprite atlas for a catch species.
 * Writes catch-scoped files under `.generated/atlases/<catchId>/` and returns
 * PNG/JSON payloads for the client to persist locally.
 */
export async function generateFishAnimation(
  input: GenerateFishAnimationInput
): Promise<GenerateFishAnimationResult> {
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

  const configured = getFishAtlasResolution();
  if (input.resolution && !parseFishAtlasResolution(input.resolution)) {
    throw {
      code: 'unsupported_resolution',
      message: `不支援的解析度「${input.resolution}」。可用：32x16、48x24、64x32、96x48。`,
    } satisfies GenerateFishAnimationFailure;
  }
  const resolution = configured ?? DEFAULT_FISH_ATLAS_RESOLUTION;
  const { frameWidth, frameHeight } = parseResolutionSize(resolution);
  const target = resolveSpeciesTarget(species);
  const generator = getFishAtlasGeneratorMode();

  if (generator === 'lab' && !process.env.XAI_API_KEY?.trim()) {
    throw {
      code: 'missing_api_key',
      message:
        '伺服器未設定 XAI_API_KEY，無法以 lab 模式產生魚動畫（可設 FISH_ATLAS_GENERATOR=procedural 做本機測試）。',
    } satisfies GenerateFishAnimationFailure;
  }

  const outDir = path.join(generatedAtlasRoot(), catchId);
  await fs.mkdir(outDir, { recursive: true });

  const script = path.join(repoRoot(), 'scripts', 'generate-fish-atlas-on-demand.mjs');
  const timeoutMs = generator === 'procedural' ? 60_000 : 20 * 60_000;
  const nodeBin = process.env.FISH_ATLAS_NODE?.trim() || process.execPath;

  await runProcess(
    nodeBin,
    [
      script,
      '--species',
      target.speciesArg,
      '--sample-id',
      target.sampleId,
      '--resolution',
      resolution,
      '--out-dir',
      outDir,
      '--mode',
      generator,
    ],
    {
      cwd: repoRoot(),
      env: {
        ...process.env,
        FISH_ATLAS_RESOLUTION: resolution,
        FISH_ATLAS_GENERATOR: generator,
      },
      timeoutMs,
    }
  );

  const pngPath = path.join(outDir, 'fish.png');
  const jsonPath = path.join(outDir, 'fish.json');
  let pngBuf: Buffer;
  let jsonText: string;
  try {
    pngBuf = await fs.readFile(pngPath);
    jsonText = await fs.readFile(jsonPath, 'utf8');
  } catch {
    throw {
      code: 'generate_failed',
      message: '產生程序結束但找不到 fish.png / fish.json。',
    } satisfies GenerateFishAnimationFailure;
  }

  let sheetJson: AsepriteJson;
  try {
    sheetJson = JSON.parse(jsonText) as AsepriteJson;
  } catch {
    throw {
      code: 'generate_failed',
      message: '產生的 fish.json 無法解析。',
    } satisfies GenerateFishAnimationFailure;
  }

  return {
    catchId,
    species,
    sampleId: target.sampleId,
    resolution,
    frameWidth: sheetJson.meta.frameWidth ?? frameWidth,
    frameHeight: sheetJson.meta.frameHeight ?? frameHeight,
    status: 'ready',
    cached: false,
    generator,
    matchedAliases: target.matchedAliases,
    pngBase64: pngBuf.toString('base64'),
    sheetJson,
    serverAtlasDir: outDir,
  };
}
