#!/usr/bin/env node
/**
 * On-demand Aseprite atlas generation for the product aquarium API.
 *
 * Node ESM port of scripts/generate-fish-atlas-on-demand.py — same CLI/env/modes.
 * Writes fish.png + fish.json into --out-dir (catch-scoped).
 *
 * Modes (FISH_ATLAS_GENERATOR or --mode):
 *   lab         — run scripts/generate-ai-fish-sheets.mjs (xAI + sharp),
 *                 then copy the configured resolution into --out-dir.
 *   procedural  — synthesize a valid 32-frame atlas locally (no xAI).
 *
 * Examples:
 *   node scripts/generate-fish-atlas-on-demand.mjs \
 *     --species bass --sample-id bass-ai --resolution 96x48 \
 *     --out-dir .generated/atlases/catch-1 --mode lab
 *
 *   FISH_ATLAS_GENERATOR=procedural node scripts/generate-fish-atlas-on-demand.mjs \
 *     --species trout --resolution 96x48 --out-dir /tmp/aq/1 --mode procedural
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const LAB_SCRIPT = path.join(ROOT, 'scripts', 'generate-ai-fish-sheets.mjs');

/** Must match lab ATLAS_TAGS / runtime player (same as Python). */
const ATLAS_TAGS = [
  { id: 'idle1', frames: 4, duration: 125 },
  { id: 'idle2', frames: 6, duration: 125 },
  { id: 'swim1', frames: 6, duration: 100 },
  { id: 'swim2', frames: 6, duration: 83 },
  { id: 'turn1', frames: 5, duration: 120 },
  { id: 'turn2', frames: 5, duration: 110 },
];

function parseRes(token) {
  const cleaned = String(token).trim().toLowerCase().replace(/×/g, 'x');
  const [w, h] = cleaned.split('x');
  return [Number(w), Number(h)];
}

function slugify(name) {
  const s = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return s || 'fish';
}

function idx(x, y, w) {
  return (y * w + x) * 4;
}

/**
 * Fill ellipse (inclusive bbox) — same integer predicate as Pillow ImagingDraw
 * (`dx=2x-x0-x1`, `dy=2y-y0-y1`, `dx²b²+dy²a² ≤ a²b²`). Edge AA may still
 * differ slightly from libImaging; polygon fill matches PIL exactly.
 */
function fillEllipse(buf, w, h, x0, y0, x1, y1, rgba) {
  const a = x1 - x0;
  const b = y1 - y0;
  const limit = a * a * b * b;
  for (let y = y0; y <= y1; y++) {
    if (y < 0 || y >= h) continue;
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || x >= w) continue;
      const dx = 2 * x - x0 - x1;
      const dy = 2 * y - y0 - y1;
      if (dx * dx * b * b + dy * dy * a * a <= limit) {
        const i = idx(x, y, w);
        buf[i] = rgba[0];
        buf[i + 1] = rgba[1];
        buf[i + 2] = rgba[2];
        buf[i + 3] = rgba[3];
      }
    }
  }
}

/** Fill triangle — barycentric on integer pixel coords (matches PIL polygon). */
function fillPolygon(buf, w, h, points, rgba) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const minX = Math.max(0, Math.min(...xs));
  const maxX = Math.min(w - 1, Math.max(...xs));
  const minY = Math.max(0, Math.min(...ys));
  const maxY = Math.min(h - 1, Math.max(...ys));
  const [x0, y0] = points[0];
  const [x1, y1] = points[1];
  const [x2, y2] = points[2];
  const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (area === 0) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const w0 = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / area;
      const w1 = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
        const i = idx(x, y, w);
        buf[i] = rgba[0];
        buf[i + 1] = rgba[1];
        buf[i + 2] = rgba[2];
        buf[i + 3] = rgba[3];
      }
    }
  }
}

function drawLine(buf, w, h, x0, y0, x1, y1, rgba) {
  let x = Math.round(x0);
  let y = Math.round(y0);
  const xEnd = Math.round(x1);
  const yEnd = Math.round(y1);
  const dx = Math.abs(xEnd - x);
  const dy = Math.abs(yEnd - y);
  const sx = x < xEnd ? 1 : -1;
  const sy = y < yEnd ? 1 : -1;
  let err = dx - dy;
  while (true) {
    if (x >= 0 && x < w && y >= 0 && y < h) {
      const i = idx(x, y, w);
      buf[i] = rgba[0];
      buf[i + 1] = rgba[1];
      buf[i + 2] = rgba[2];
      buf[i + 3] = rgba[3];
    }
    if (x === xEnd && y === yEnd) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

async function nearestResize(buf, srcW, srcH, dstW, dstH) {
  return sharp(buf, { raw: { width: srcW, height: srcH, channels: 4 } })
    .resize(dstW, dstH, { kernel: sharp.kernel.nearest })
    .ensureAlpha()
    .raw()
    .toBuffer();
}

async function writeAsepriteAtlas(outDir, frames, { fw, fh, sampleId, speciesName, durations }) {
  fs.mkdirSync(outDir, { recursive: true });
  const sheetW = fw * frames.length;
  const sheetH = fh;
  const sheet = Buffer.alloc(sheetW * sheetH * 4, 0);

  const frameMap = {};
  const frameKeys = [];

  for (let i = 0; i < frames.length; i++) {
    const fitted = await nearestResize(frames[i], fw, fh, fw, fh);
    // paste fitted at (i*fw, 0) with alpha
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const si = idx(x, y, fw);
        const a = fitted[si + 3];
        if (!a) continue;
        const di = idx(i * fw + x, y, sheetW);
        sheet[di] = fitted[si];
        sheet[di + 1] = fitted[si + 1];
        sheet[di + 2] = fitted[si + 2];
        sheet[di + 3] = a;
      }
    }
    const key = `frame_${String(i).padStart(4, '0')}`;
    frameKeys.push(key);
    frameMap[key] = {
      frame: { x: i * fw, y: 0, w: fw, h: fh },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: fw, h: fh },
      sourceSize: { w: fw, h: fh },
      duration: durations[i],
    };
  }

  let cursor = 0;
  const frameTags = [];
  for (const tag of ATLAS_TAGS) {
    const n = tag.frames;
    frameTags.push({
      name: tag.id,
      from: cursor,
      to: cursor + n - 1,
      direction: 'forward',
    });
    cursor += n;
  }

  const meta = {
    app: 'fishing-app-on-demand',
    version: '1.0',
    image: 'fish.png',
    format: 'RGBA8888',
    size: { w: sheetW, h: sheetH },
    scale: '1',
    frameTags,
    frameKeys,
    frameWidth: fw,
    frameHeight: fh,
    frameCount: frames.length,
    sampleId,
    resolution: `${fw}x${fh}`,
    species: speciesName,
  };

  await sharp(sheet, { raw: { width: sheetW, height: sheetH, channels: 4 } })
    .png()
    .toFile(path.join(outDir, 'fish.png'));
  fs.writeFileSync(
    path.join(outDir, 'fish.json'),
    `${JSON.stringify({ frames: frameMap, meta }, null, 2)}\n`,
    'utf8'
  );
}

function drawFishFrame(fw, fh, { phase, tag, color }) {
  const buf = Buffer.alloc(fw * fh * 4, 0);
  const marginX = Math.max(2, Math.floor(fw / 12));
  const marginY = Math.max(2, Math.floor(fh / 5));
  const body = [marginX, marginY, fw - marginX - Math.floor(fw / 8), fh - marginY];
  fillEllipse(buf, fw, fh, body[0], body[1], body[2], body[3], [...color, 255]);

  const wag = Math.trunc((phase - 0.5) * Math.floor(fh / 4));
  const midY = Math.floor(fh / 2);
  const tail = [
    [fw - marginX - Math.floor(fw / 8), midY],
    [fw - 2, midY - Math.floor(fh / 4) + wag],
    [fw - 2, midY + Math.floor(fh / 4) + wag],
  ];
  fillPolygon(buf, fw, fh, tail, [...color, 255]);

  const ex = marginX + Math.floor((body[2] - body[0]) / 4);
  const ey = midY - Math.max(1, Math.floor(fh / 10));
  const er = Math.max(1, Math.floor(Math.min(fw, fh) / 16));
  fillEllipse(buf, fw, fh, ex - er, ey - er, ex + er, ey + er, [20, 20, 20, 255]);

  if (tag === 'idle2' && phase > 0.3 && phase < 0.7) {
    drawLine(buf, fw, fh, ex, midY + er, ex + er * 2, midY + er, [20, 20, 20, 255]);
  }
  return buf;
}

function speciesColor(name) {
  const key = name.toLowerCase();
  if (key.includes('trout') || name.includes('鱒') || name.includes('鳟')) {
    return [180, 140, 120];
  }
  if (
    key.includes('snake') ||
    name.includes('雷') ||
    name.includes('黑魚') ||
    name.includes('黑鱼')
  ) {
    return [60, 90, 70];
  }
  if (key.includes('bass') || name.includes('鱸') || name.includes('鲈')) {
    return [90, 120, 70];
  }
  let h = 0;
  for (const c of name) h += c.codePointAt(0) ?? 0;
  h = h % 180;
  return [40 + (h % 80), 80 + ((h * 3) % 90), 70 + ((h * 5) % 80)];
}

async function generateProcedural(outDir, { fw, fh, sampleId, species }) {
  const color = speciesColor(species);
  const frames = [];
  const durations = [];
  for (const tag of ATLAS_TAGS) {
    const n = tag.frames;
    for (let i = 0; i < n; i++) {
      const phase = i === 0 ? 0 : i / Math.max(1, n - 1);
      frames.push(drawFishFrame(fw, fh, { phase, tag: tag.id, color }));
      durations.push(Number(tag.duration));
    }
  }
  await writeAsepriteAtlas(outDir, frames, {
    fw,
    fh,
    sampleId,
    speciesName: species,
    durations,
  });
  console.log(`procedural atlas → ${path.join(outDir, 'fish.png')}`);
}

function generateLab(outDir, { species, sampleId, resolution }) {
  if (!fs.existsSync(LAB_SCRIPT)) {
    console.error(`ERROR: lab script missing at ${LAB_SCRIPT}`);
    process.exit(1);
  }
  const env = { ...process.env, FISH_ATLAS_RESOLUTION: resolution };
  const args = [
    LAB_SCRIPT,
    '--species',
    species,
    '--sample-id',
    sampleId,
    '--resolution',
    resolution,
    '--from-reference',
  ];
  console.log('running:', process.execPath, args.join(' '));
  const result = spawnSync(process.execPath, args, {
    cwd: ROOT,
    env,
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
  const src = path.join(
    ROOT,
    'experiments',
    'pixel-fish-animation',
    'assets',
    sampleId,
    resolution
  );
  const png = path.join(src, 'fish.png');
  const js = path.join(src, 'fish.json');
  if (!fs.existsSync(png) || !fs.existsSync(js)) {
    console.error(`ERROR: lab did not produce ${png} / ${js}`);
    process.exit(1);
  }
  fs.mkdirSync(outDir, { recursive: true });
  fs.copyFileSync(png, path.join(outDir, 'fish.png'));
  fs.copyFileSync(js, path.join(outDir, 'fish.json'));
  console.log(`lab atlas copied → ${path.join(outDir, 'fish.png')}`);
}

async function main() {
  const { values } = parseArgs({
    options: {
      species: { type: 'string' },
      'sample-id': { type: 'string' },
      resolution: {
        type: 'string',
        default: process.env.FISH_ATLAS_RESOLUTION || '96x48',
      },
      'out-dir': { type: 'string' },
      mode: {
        type: 'string',
        default: process.env.FISH_ATLAS_GENERATOR || 'lab',
      },
    },
    allowPositionals: false,
  });

  if (!values.species || !values['out-dir']) {
    console.error('ERROR: --species and --out-dir are required');
    process.exit(2);
  }
  const mode = values.mode === 'procedural' ? 'procedural' : 'lab';
  const sampleId = values['sample-id'] || `${slugify(values.species)}-ai`;
  const [fw, fh] = parseRes(values.resolution);
  const outDir = path.resolve(values['out-dir']);

  if (mode === 'procedural') {
    await generateProcedural(outDir, {
      fw,
      fh,
      sampleId,
      species: values.species,
    });
  } else {
    generateLab(outDir, {
      species: values.species,
      sampleId,
      resolution: `${fw}x${fh}`,
    });
  }
  console.log('DONE');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
