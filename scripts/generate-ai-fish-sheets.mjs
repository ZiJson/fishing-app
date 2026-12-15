#!/usr/bin/env node
/**
 * Generate AI pixel-art fish as Aseprite atlas via xAI grok-imagine-image-2.0.
 *
 * Node ESM port of experiments/pixel-fish-animation/scripts/generate-ai-fish-sheets.py.
 * ROOT is the lab dir (experiments/pixel-fish-animation), matching Python parents[1].
 *
 * Primary output under assets/<sample-id>/<W>x<H>/:
 *   fish.png   — single horizontal atlas
 *   fish.json  — Aseprite hash export with meta.frameTags
 *
 * Requires: XAI_API_KEY, sharp. Never prints the API key.
 */

import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import { Buffer } from "node:buffer";
import sharp from "sharp";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** Lab root — same as Python ROOT = Path(__file__).resolve().parents[1] under scripts/. */
const ROOT = path.resolve(__dirname, "../experiments/pixel-fish-animation");
const API = "https://api.x.ai/v1/images";
const MODEL = "grok-imagine-image-2.0";

const ALL_RESOLUTIONS = [
  [32, 16],
  [48, 24],
  [64, 32],
  [96, 48],
];
/** @type {[number, number][]} */
let RESOLUTIONS = ALL_RESOLUTIONS.map(([w, h]) => /** @type {[number, number]} */ ([w, h]));

const ATLAS_TAGS = [
  { id: "idle1", frames: 4, mouth: "closed", label: "closed mouth micro-motion", duration: 125 },
  { id: "idle2", frames: 6, mouth: "open-close", label: "idle with mouth cycle", duration: 125 },
  { id: "swim1", frames: 6, label: "natural cruise mild S-curve", duration: 100 },
  { id: "swim2", frames: 6, label: "deep / aggressive wag", duration: 83 },
  { id: "turn1", frames: 5, label: "standard SE→front→SW", duration: 120 },
  { id: "turn2", frames: 5, label: "banked / tight roll", duration: 110 },
];
const IDLE_VARIANTS = ATLAS_TAGS.filter((t) => t.id.startsWith("idle"));
const SWIM_VARIANTS = ATLAS_TAGS.filter((t) => t.id.startsWith("swim"));
const TURN_VARIANTS = ATLAS_TAGS.filter((t) => t.id.startsWith("turn"));
const ATLAS_FRAME_COUNT = ATLAS_TAGS.reduce((s, t) => s + t.frames, 0); // 32
const IDLE_SHEET_FRAMES = IDLE_VARIANTS.reduce((s, v) => s + v.frames, 0);
const SWIM_SHEET_FRAMES = SWIM_VARIANTS.reduce((s, v) => s + v.frames, 0);
const TURN_SHEET_FRAMES = TURN_VARIANTS.reduce((s, v) => s + v.frames, 0);

const CHROMA_TOL = 48;
const CHROMA_G_MAX = 72;
const MUST_KEEP =
  "same fish identity, same scale/crop, solid pure magenta #FF00FF background, " +
  "pixel-art, 1px outline, no text";
const MUST_NOT_COMMON =
  "photorealism; extra fish; watermark; UI text; changing species colors; holes in body";

const TAG_LAWS = {
  idle1:
    "TAG LAW idle1: Stay in place. Mouth CLOSED on EVERY frame. Alive micro-motion only " +
    "(soft dorsal/pectoral/breathing). No jaw open, no swim S-curve, no turn, no travel.",
  idle2:
    "TAG LAW idle2: Stay-in-place idle with a mouth open-close cycle. Soft living " +
    "micro-motion OK (fins/breathing). Not swim wag, not turn. Mouth must clearly open " +
    "and close across frames.",
  swim1:
    "TAG LAW swim1: REDRAW the fish in a natural gentle CRUISE swim pose. Do NOT copy the " +
    "reference rest silhouette. Whole-body mild S-curve with CONNECTED spine (mid-body + " +
    "peduncle + caudal bend together — never hinge/warp only the tail). Facing RIGHT. " +
    "Mouth CLOSED. Clearly swimming, not idle. Amplitude SMALL vs swim2 deep wag. " +
    "Reference image = identity/colors/crop only.",
  swim2:
    "TAG LAW swim2: Aggressive deep wag. Strong caudal extremes + pronounced S. " +
    "Facing RIGHT. Clearly LARGER motion than swim1. Mouth closed.",
  turn1:
    "TAG LAW turn1: Standard yaw turn. Path: RIGHT side → SE 3/4 → FRONT → SW 3/4 → " +
    "LEFT exit rest. Small bank only. Not a rolled/banked spin.",
  turn2:
    "TAG LAW turn2: Banked/tight roll turn. Same facing milestones as turn1 but HEAVY " +
    "dorsal lean / tilt. Must look different from turn1.",
};

const TAG_MUST_NOT = {
  idle1: "open mouth; jaw drop; swim S-curve; travel; turn; extreme fin pose",
  idle2: "swim wag; turn; travel; extreme body S-curve",
  swim1:
    "idle-only micro-motion; straight motionless body/tail; looking like idle1; " +
    "detached/warped-only tail; head/tail separation; open mouth wide; turn; " +
    "travel out of place; swim2-level extreme deep wag",
  swim2: "tiny cruise-only motion; open mouth wide; turn",
  turn1: "heavy roll/bank; spin; open mouth; leaving the SE→front→SW path",
  turn2: "flat yaw-only turn identical to turn1; open mouth",
};

const IDENTITY_CARDS = {
  "largemouth bass":
    "IDENTITY: same largemouth bass as reference — olive back, cream belly, dark lateral " +
    "blotches, oversized jaw. Facing RIGHT unless this is a turn mid/end frame. " +
    "Magenta #FF00FF BG.",
  "rainbow trout":
    "IDENTITY: same rainbow trout as reference — silvery-olive body, rose/coral lateral " +
    "stripe (not #FF00FF), dark spots, forked tail. Facing RIGHT unless turn mid/end. " +
    "Magenta #FF00FF BG.",
  "northern snakehead":
    "IDENTITY: same northern snakehead as reference — elongated torpedo body, flat " +
    "snake-like head, mottled dark-olive / brown blotches, long continuous dorsal, " +
    "rounded caudal. Facing RIGHT unless turn mid/end. Magenta #FF00FF BG.",
};

/** @typedef {{ name: string, tag: string, local_i: number, mode: "copy_base"|"edit", delta: string, ref: "base"|"prev" }} PoseFrame */

const SPECIES_PRESETS = {
  bass: [
    "largemouth bass",
    "bass-ai",
    "16-bit era indie game pixel art sprite of one adult largemouth bass " +
      "(Micropterus salmoides, 大嘴黑鱸). Olive-green back fading to cream belly, " +
      "dark lateral blotches, oversized jaw, spiny then soft dorsal fins, " +
      "forked caudal fin, visible eye with dark iris. Hard chunky pixels, limited " +
      "palette (~24 colors), crisp 1-pixel outline, no anti-aliasing, no blur, " +
      "no photorealism. Flat solid pure magenta #FF00FF background (chroma key).",
  ],
  trout: [
    "rainbow trout",
    "trout-ai",
    "16-bit era indie game pixel art sprite of one adult rainbow trout " +
      "(Oncorhynchus mykiss). Opaque silvery-olive body with a rose/coral lateral " +
      "stripe (NOT pure magenta #FF00FF — that color is background only), small dark " +
      "spots on back and dorsal/caudal fins, soft adipose fin hint, forked tail. " +
      "Body fill must stay opaque (no holes). Hard chunky pixels, limited palette " +
      "(~24 colors), crisp 1-pixel outline, no anti-aliasing. Flat solid pure magenta " +
      "#FF00FF background (chroma key).",
  ],
  snakehead: [
    "northern snakehead",
    "snakehead-ai",
    "16-bit era indie game pixel art sprite of one adult northern snakehead " +
      "(Channa argus, 雷魚／鱸魚風格). Elongated torpedo body, flat snake-like head " +
      "with wide jaw, mottled dark olive-brown irregular blotches over a lighter " +
      "flank, long continuous soft dorsal fin, long anal fin, rounded caudal, " +
      "visible predatory eye. Body fill must stay opaque (no holes). Hard chunky " +
      "pixels, limited palette (~24 colors), crisp 1-pixel outline, no anti-aliasing, " +
      "no photorealism. Flat solid pure magenta #FF00FF background (chroma key).",
  ],
};

const SWIM1_PHASE = {
  1: "up",
  2: "up_peak",
  3: "down",
  4: "down_return",
};

const LEGACY_ALIASES = {
  ...Object.fromEntries([...Array(6)].map((_, i) => [`swim_${i}`, `swim1_${i}`])),
  ...Object.fromEntries([...Array(6)].map((_, i) => [`swim${i}`, `swim1_${i}`])),
  ...Object.fromEntries([...Array(5)].map((_, i) => [`turn_${i}`, `turn1_${i}`])),
  ...Object.fromEntries([...Array(5)].map((_, i) => [`turn${i}`, `turn1_${i}`])),
};

// --- Image helpers (sharp raw RGBA) ---

/**
 * @typedef {{ data: Buffer, width: number, height: number }} RgbaImage
 */

/** @param {Buffer|string} input */
async function loadRgba(input) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: Buffer.from(data), width: info.width, height: info.height };
}

/** @param {RgbaImage} img */
async function encodePng(img) {
  return sharp(img.data, {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** @param {string} filePath @param {RgbaImage} img */
async function savePng(filePath, img) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const buf = await encodePng(img);
  fs.writeFileSync(filePath, buf);
  console.log(`  wrote ${path.relative(ROOT, filePath)} (${img.width}x${img.height})`);
}

/** @param {RgbaImage} img */
async function encodeJpegDataUrl(img) {
  const jpeg = await sharp(img.data, {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .removeAlpha()
    .jpeg({ quality: 92 })
    .toBuffer();
  return "data:image/jpeg;base64," + jpeg.toString("base64");
}

/** @param {string} name */
function slugify(name) {
  let s = name.trim().toLowerCase();
  s = s.replace(/[^a-z0-9]+/g, "-");
  return s.replace(/-+/g, "-").replace(/^-|-$/g, "") || "fish";
}

function apiKey() {
  const key = (process.env.XAI_API_KEY || "").trim();
  if (!key) {
    console.error("ERROR: XAI_API_KEY missing");
    process.exit(2);
  }
  return key;
}

/** @param {string} apiPath @param {object} payload @param {number} [timeoutMs] */
async function postJson(apiPath, payload, timeoutMs = 180_000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(`${API}${apiPath}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey()}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`HTTP ${resp.status}: ${text.slice(0, 400)}`);
    }
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

/** @param {string} b64 */
async function b64ToImage(b64) {
  return loadRgba(Buffer.from(b64, "base64"));
}

/**
 * @param {string} prompt
 * @param {{ aspect_ratio?: string, quality?: string }} [opts]
 */
async function generate(prompt, opts = {}) {
  const aspect_ratio = opts.aspect_ratio ?? "2:1";
  const quality = opts.quality ?? "medium";
  const body = {
    model: MODEL,
    prompt,
    n: 1,
    aspect_ratio,
    resolution: "1k",
    quality,
    response_format: "b64_json",
  };
  console.log(`  generate… (${prompt.length} chars)`);
  const t0 = Date.now();
  const out = await postJson("/generations", body);
  console.log(`  done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  const item = out.data[0];
  if (item.b64_json) return b64ToImage(item.b64_json);
  const imgResp = await fetch(item.url);
  return loadRgba(Buffer.from(await imgResp.arrayBuffer()));
}

/**
 * @param {RgbaImage} image
 * @param {string} prompt
 * @param {{ aspect_ratio?: string, quality?: string }} [opts]
 */
async function edit(image, prompt, opts = {}) {
  const aspect_ratio = opts.aspect_ratio ?? "2:1";
  const quality = opts.quality ?? "medium";
  const dataUrl = await encodeJpegDataUrl(image);
  const body = {
    model: MODEL,
    prompt,
    image: { url: dataUrl, type: "image_url" },
    aspect_ratio,
    resolution: "1k",
    quality,
    response_format: "b64_json",
  };
  console.log(`  edit… (${prompt.length} chars)`);
  const t0 = Date.now();
  const out = await postJson("/edits", body);
  console.log(`  done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  const item = out.data[0];
  if (item.b64_json) return b64ToImage(item.b64_json);
  const imgResp = await fetch(item.url);
  return loadRgba(Buffer.from(await imgResp.arrayBuffer()));
}

/** @param {number} r @param {number} g @param {number} b */
function isChromaBg(r, g, b) {
  if (g > CHROMA_G_MAX) return false;
  if (r < 150) return false;
  if (Math.abs(r - 255) <= CHROMA_TOL && Math.abs(b - 255) <= CHROMA_TOL) return true;
  if (b >= 90 && r >= 180 && r + b > 2 * g + 100 && r - g >= 120) return true;
  return false;
}

/** @param {number} r @param {number} g @param {number} b */
function isCreamBelly(r, g, b) {
  if (r < 165 || g < 145) return false;
  if (Math.abs(r - g) > 45 || g < b - 5 || r - b > 95) return false;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  if (mx <= 0) return false;
  const sat = (mx - mn) / mx;
  if (sat > 0.42) return false;
  return true;
}

/** @param {number} r @param {number} g @param {number} b */
function isEyeOrange(r, g, b) {
  if (r < 170 || b > 130 || g > 200) return false;
  if (r - g < 15 || r - b < 55) return false;
  return g >= 60 && g <= 190;
}

/** @param {number} r @param {number} g @param {number} b */
function isFringeSpill(r, g, b) {
  if (isCreamBelly(r, g, b) || isEyeOrange(r, g, b)) return false;
  if (isChromaBg(r, g, b)) return true;
  const magentaDir = r + b - 2 * g;
  if (
    magentaDir >= 50 &&
    r - g >= 25 &&
    b - g >= 15 &&
    r >= 40 &&
    b >= 25 &&
    (g <= 40 || magentaDir >= 80)
  ) {
    return true;
  }
  if (r >= 120 && b >= 70 && g <= 110 && r - g >= 45 && magentaDir >= 60) return true;
  if (r >= 140 && g >= 70 && b >= 95 && r - g >= 40 && b >= g - 5 && !(g > b + 20 && b < 110)) {
    return true;
  }
  return false;
}

/**
 * PIL MaxFilter equivalent on single-channel buffer (odd kernel).
 * @param {Uint8Array|Buffer} src
 * @param {number} w
 * @param {number} h
 * @param {number} k odd
 */
function maxFilter(src, w, h, k) {
  const r = Math.floor(k / 2);
  const out = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let best = 0;
      for (let dy = -r; dy <= r; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        const row = ny * w;
        for (let dx = -r; dx <= r; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          const v = src[row + nx];
          if (v > best) best = v;
        }
      }
      out[y * w + x] = best;
    }
  }
  return out;
}

/**
 * Clear fringe-spill pixels that touch (or sit next to) transparency.
 * @param {RgbaImage} img
 * @param {{ grow?: number }} [opts]
 * @returns {RgbaImage}
 */
function stripEdgeFringe(img, opts = {}) {
  const grow = opts.grow ?? 3;
  const { width: w, height: h } = img;
  const data = Buffer.from(img.data);
  const alpha = Buffer.alloc(w * h);
  for (let i = 0; i < w * h; i++) alpha[i] = data[i * 4 + 3];
  const inv = Buffer.alloc(w * h);
  for (let i = 0; i < w * h; i++) inv[i] = 255 - alpha[i];
  const k = grow % 2 === 1 ? grow : grow + 1;
  const halo = maxFilter(inv, w, h, k);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (halo[i] <= 200) continue;
      const o = i * 4;
      const a = data[o + 3];
      if (!a) continue;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      if (isFringeSpill(r, g, b)) {
        data[o] = 0;
        data[o + 1] = 0;
        data[o + 2] = 0;
        data[o + 3] = 0;
      }
    }
  }
  return { data, width: w, height: h };
}

/** @param {RgbaImage} img @returns {RgbaImage} */
function chromaKey(img) {
  const { width: w, height: h } = img;
  const data = Buffer.from(img.data);

  function isBgPixel(r, g, b, a) {
    if (a < 8) return true;
    if (isChromaBg(r, g, b)) return true;
    if (r >= 252 && g >= 252 && b >= 252) return true;
    return false;
  }

  const seen = new Uint8Array(w * h);
  /** @type {[number, number][]} */
  const q = [];
  let qh = 0;

  function enqueue(x, y) {
    const i = y * w + x;
    if (seen[i]) return;
    const o = i * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const a = data[o + 3];
    if (!isBgPixel(r, g, b, a)) return;
    seen[i] = 1;
    q.push([x, y]);
  }

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (qh < q.length) {
    const [x, y] = q[qh++];
    const o = (y * w + x) * 4;
    data[o] = 0;
    data[o + 1] = 0;
    data[o + 2] = 0;
    data[o + 3] = 0;
    if (x > 0) enqueue(x - 1, y);
    if (x + 1 < w) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y + 1 < h) enqueue(x, y + 1);
  }

  return stripEdgeFringe({ data, width: w, height: h }, { grow: 5 });
}

/**
 * @param {RgbaImage} img
 * @returns {"left"|"right"|null}
 */
function facingHint(img) {
  const { data, width: w, height: h } = img;
  let l = w,
    t = h,
    r = 0,
    b = 0;
  let any = false;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 0) {
        any = true;
        if (x < l) l = x;
        if (y < t) t = y;
        if (x + 1 > r) r = x + 1;
        if (y + 1 > b) b = y + 1;
      }
    }
  }
  if (!any) return null;
  const bw = r - l;
  const bh = b - t;
  if (bw < 8 || bh < 4) return null;
  const band = Math.max(2, Math.floor(bw / 5));

  function maxColH(x0, x1) {
    let best = 0;
    for (let x = x0; x < x1; x++) {
      let col = 0;
      for (let y = t; y < b; y++) {
        if (data[(y * w + x) * 4 + 3] > 16) col++;
      }
      if (col > best) best = col;
    }
    return best;
  }

  const leftH = maxColH(l, l + band);
  const rightH = maxColH(r - band, r);
  if (Math.abs(leftH - rightH) < Math.max(2, Math.floor(0.18 * Math.max(leftH, rightH, 1)))) {
    return null;
  }
  return leftH < rightH ? "left" : "right";
}

/** @param {RgbaImage} img @returns {RgbaImage} */
function forceFacingRight(img) {
  const hint = facingHint(img);
  if (hint !== "left") return img;
  const { data, width: w, height: h } = img;
  const out = Buffer.alloc(data.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const src = (y * w + x) * 4;
      const dst = (y * w + (w - 1 - x)) * 4;
      out[dst] = data[src];
      out[dst + 1] = data[src + 1];
      out[dst + 2] = data[src + 2];
      out[dst + 3] = data[src + 3];
    }
  }
  return { data: out, width: w, height: h };
}

/**
 * @param {RgbaImage} img
 * @param {number} [padFrac]
 * @returns {[number, number, number, number]}
 */
function bboxOpaque(img, padFrac = 0.06) {
  const { data, width: w, height: h } = img;
  let l = w,
    t = h,
    r = 0,
    b = 0;
  let any = false;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 0) {
        any = true;
        if (x < l) l = x;
        if (y < t) t = y;
        if (x + 1 > r) r = x + 1;
        if (y + 1 > b) b = y + 1;
      }
    }
  }
  if (!any) return [0, 0, w, h];
  const padX = Math.floor((r - l) * padFrac);
  const padY = Math.floor((b - t) * padFrac);
  return [
    Math.max(0, l - padX),
    Math.max(0, t - padY),
    Math.min(w, r + padX),
    Math.min(h, b + padY),
  ];
}

/**
 * @param {RgbaImage} img
 * @param {[number, number, number, number]} box
 * @returns {RgbaImage}
 */
function cropRgba(img, box) {
  const [l, t, r, b] = box;
  const cw = r - l;
  const ch = b - t;
  const out = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const srcRow = ((t + y) * img.width + l) * 4;
    out.set(img.data.subarray(srcRow, srcRow + cw * 4), y * cw * 4);
  }
  return { data: out, width: cw, height: ch };
}

/**
 * @param {RgbaImage} img
 * @param {number} nw
 * @param {number} nh
 */
async function resizeNearest(img, nw, nh) {
  const { data, info } = await sharp(img.data, {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .resize(nw, nh, { kernel: "nearest", fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: Buffer.from(data), width: info.width, height: info.height };
}

/**
 * @param {RgbaImage} canvas
 * @param {RgbaImage} src
 * @param {number} ox
 * @param {number} oy
 */
function alphaComposite(canvas, src, ox, oy) {
  const { data: dst, width: cw, height: ch } = canvas;
  const { data: s, width: sw, height: sh } = src;
  for (let y = 0; y < sh; y++) {
    const dy = oy + y;
    if (dy < 0 || dy >= ch) continue;
    for (let x = 0; x < sw; x++) {
      const dx = ox + x;
      if (dx < 0 || dx >= cw) continue;
      const si = (y * sw + x) * 4;
      const sa = s[si + 3];
      if (!sa) continue;
      const di = (dy * cw + dx) * 4;
      if (sa === 255) {
        dst[di] = s[si];
        dst[di + 1] = s[si + 1];
        dst[di + 2] = s[si + 2];
        dst[di + 3] = 255;
      } else {
        const da = dst[di + 3];
        const outA = sa + Math.floor((da * (255 - sa)) / 255);
        if (outA === 0) {
          dst[di] = 0;
          dst[di + 1] = 0;
          dst[di + 2] = 0;
          dst[di + 3] = 0;
        } else {
          dst[di] = Math.floor((s[si] * sa + (dst[di] * da * (255 - sa)) / 255) / outA);
          dst[di + 1] = Math.floor((s[si + 1] * sa + (dst[di + 1] * da * (255 - sa)) / 255) / outA);
          dst[di + 2] = Math.floor((s[si + 2] * sa + (dst[di + 2] * da * (255 - sa)) / 255) / outA);
          dst[di + 3] = outA;
        }
      }
    }
  }
}

/**
 * @param {RgbaImage} img
 * @param {number} fw
 * @param {number} fh
 * @param {{ face_right?: boolean }} [opts]
 */
async function fitFrame(img, fw, fh, opts = {}) {
  let keyed = chromaKey(img);
  if (opts.face_right) keyed = forceFacingRight(keyed);
  const cropped = cropRgba(keyed, bboxOpaque(keyed));
  const margin = Math.max(1, Math.floor(Math.min(fw, fh) / 16));
  const maxW = fw - 2 * margin;
  const maxH = fh - 2 * margin;
  const scale = Math.min(maxW / cropped.width, maxH / cropped.height);
  const nw = Math.max(1, Math.round(cropped.width * scale));
  const nh = Math.max(1, Math.round(cropped.height * scale));
  const scaled = await resizeNearest(cropped, nw, nh);
  const canvas = {
    data: Buffer.alloc(fw * fh * 4),
    width: fw,
    height: fh,
  };
  alphaComposite(canvas, scaled, Math.floor((fw - nw) / 2), Math.floor((fh - nh) / 2));
  return stripEdgeFringe(canvas, { grow: 3 });
}

function genericBaseStyle(speciesName, extra) {
  const extraBit = extra && extra.trim() ? ` ${extra.trim()}` : "";
  return (
    `16-bit era indie game pixel art sprite of one adult ${speciesName}.` +
    `${extraBit} Hard chunky pixels, limited palette (~24 colors), crisp ` +
    "1-pixel outline, no anti-aliasing, no photorealism. Flat solid pure magenta " +
    "#FF00FF background (chroma key). No text, watermark, shadow, water, or extras."
  );
}

/** @param {string} fish */
function identityCard(fish) {
  const key = fish.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(IDENTITY_CARDS, key)) {
    return IDENTITY_CARDS[key];
  }
  return (
    `IDENTITY: same ${fish} as reference. Facing RIGHT unless this is a turn mid/end ` +
    "frame. Magenta #FF00FF BG."
  );
}

/**
 * @param {string} fish
 * @param {PoseFrame} frame
 */
function buildEditPrompt(fish, frame) {
  const tagN = ATLAS_TAGS.find((t) => t.id === frame.tag).frames;
  const extra = TAG_MUST_NOT[frame.tag] || "";
  const mustNot = extra ? `${MUST_NOT_COMMON}; ${extra}` : MUST_NOT_COMMON;
  return (
    `${identityCard(fish)}\n\n` +
    `${TAG_LAWS[frame.tag]}\n\n` +
    `This frame (${frame.tag}_${frame.local_i}/${tagN}): ${frame.delta}\n` +
    `Keep: ${MUST_KEEP}.\n` +
    `Must not: ${mustNot}.`
  );
}

/** @param {string} fish @param {string} phase */
function buildSwim1ForcePrompt(fish, phase) {
  const phaseDelta = {
    up: "STRONG caudal UP + pronounced whole-body S. Mid-body opposite bow. Connected spine.",
    up_peak: "EXTREME caudal UP, deep body arch / pronounced S. Connected whole fish.",
    down: "STRONG caudal DOWN + opposite pronounced S. Mid-body opposite bow. Connected spine.",
    down_return:
      "STRONG caudal mid-DOWN returning from stroke; still clear reverse S. Connected spine.",
  }[phase];
  return (
    `${identityCard(fish)}\n\n` +
    "TAG LAW: REDRAW entire fish. STRONG caudal + pronounced whole-body S-curve. " +
    "Connected spine (never hinged/detached tail). Facing RIGHT. Mouth CLOSED. " +
    "Reference is identity/colors only — do NOT copy rest silhouette.\n\n" +
    `PASS 1 — FORCE POSE (temporary): ${phaseDelta} ` +
    "Motion must clearly change the silhouette vs rest.\n" +
    `Keep: ${MUST_KEEP}.\n` +
    `Must not: ${MUST_NOT_COMMON}; copying rest pose; hinged detached tail only; open mouth; turn.`
  );
}

/** @param {string} fish @param {string} phase */
function buildSwim1SoftenPrompt(fish, phase) {
  const phaseNote = {
    up: "caudal tip gently UP",
    up_peak: "caudal tip UP (cruise peak, below deep-wag extremes)",
    down: "caudal tip gently DOWN",
    down_return: "caudal mid-down, almost leveling but still swimming",
  }[phase];
  return (
    `${identityCard(fish)}\n\n` +
    "TAG LAW swim1: Keep the SAME connected whole-body S-curve direction, but REDUCE the " +
    "bend a LOT — about ONE-THIRD of the current caudal tip displacement — for a gentle " +
    `cruise (${phaseNote}). Spine stays continuous (head/body/tail one fish). ` +
    "Still clearly swimming, not idle/rest. Facing RIGHT. Mouth CLOSED.\n\n" +
    `Keep: ${MUST_KEEP}.\n` +
    `Must not: ${MUST_NOT_COMMON}; extreme deep wag; flattening completely to straight rest; ` +
    "hinged/detached tail; open mouth."
  );
}

/** @param {string} fish */
function buildSwim1ReturnPrompt(fish) {
  return (
    `${identityCard(fish)}\n\n` +
    "TAG LAW swim1: Soften this cruise stroke toward rest, but KEEP a mild reverse S — " +
    "caudal tip still slightly DOWN, body almost leveling. Connected whole-body spine. " +
    "Facing RIGHT. Mouth CLOSED. Still clearly swimming (not straight idle).\n\n" +
    `Keep: ${MUST_KEEP}.\n` +
    `Must not: ${MUST_NOT_COMMON}; flattening completely to straight rest; hinged tail; ` +
    "open mouth; extreme wag."
  );
}

/**
 * @param {RgbaImage} base
 * @param {string} fish
 * @param {number} localI
 * @param {{ prev?: RgbaImage|null }} [opts]
 */
async function editSwim1Cruise(base, fish, localI, opts = {}) {
  const prev = opts.prev ?? null;
  if (localI === 4 && prev != null) {
    console.log("  swim1 return AI edit ← prev down-stroke (no warp_base)");
    return edit(prev, buildSwim1ReturnPrompt(fish));
  }
  const phase = SWIM1_PHASE[localI];
  console.log(`  swim1 two-pass AI edit phase=${phase} (no warp_base)`);
  const forced = await edit(base, buildSwim1ForcePrompt(fish, phase));
  return edit(forced, buildSwim1SoftenPrompt(fish, phase));
}

/** @param {string} sampleId */
async function findReference(sampleId) {
  const raw = path.join(ROOT, "scripts", `_ai_${sampleId}_raw`);
  for (const name of ["base.png", "idle1_0.png", "idle0.png", "neutral.png"]) {
    const p = path.join(raw, name);
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      console.log(`  reference: ${path.relative(ROOT, p)}`);
      return loadRgba(p);
    }
  }
  const atlas = path.join(ROOT, "assets", sampleId, "96x48", "fish.png");
  if (fs.existsSync(atlas) && fs.statSync(atlas).isFile()) {
    console.log(`  reference: ${path.relative(ROOT, atlas)} (frame 0)`);
    const im = await loadRgba(atlas);
    const frame = cropRgba(im, [0, 0, 96, 48]);
    return resizeNearest(frame, 1408, 704);
  }
  return null;
}

/**
 * @param {string} outDir
 * @param {[string, number, RgbaImage, number][]} fittedByTagFrame
 * @param {{ fw: number, fh: number, sampleId: string, speciesName: string }} opts
 */
async function writeAsepriteAtlas(outDir, fittedByTagFrame, opts) {
  const { fw, fh, sampleId, speciesName } = opts;
  const total = fittedByTagFrame.length;
  const atlas = {
    data: Buffer.alloc(fw * total * fh * 4),
    width: fw * total,
    height: fh,
  };
  /** @type {Record<string, object>} */
  const frames = {};
  /** @type {object[]} */
  const tagsMeta = [];
  /** @type {string[]} */
  const frameKeys = [];
  let cursor = 0;
  /** @type {Record<string, number[]>} */
  const tagSpans = {};

  for (const [tag, localI, img, duration] of fittedByTagFrame) {
    const key = `${tag}_${localI}`;
    const x = cursor * fw;
    alphaComposite(atlas, img, x, 0);
    frames[key] = {
      frame: { x, y: 0, w: fw, h: fh },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: fw, h: fh },
      sourceSize: { w: fw, h: fh },
      duration,
    };
    frameKeys.push(key);
    if (!tagSpans[tag]) tagSpans[tag] = [];
    tagSpans[tag].push(cursor);
    cursor += 1;
  }

  for (const tag of ATLAS_TAGS.map((t) => t.id)) {
    const idxs = tagSpans[tag];
    const note = ATLAS_TAGS.find((t) => t.id === tag)?.label ?? tag;
    tagsMeta.push({
      name: tag,
      from: idxs[0],
      to: idxs[idxs.length - 1],
      direction: "forward",
      data: note,
    });
  }

  fs.mkdirSync(outDir, { recursive: true });
  const pngPath = path.join(outDir, "fish.png");
  const jsonPath = path.join(outDir, "fish.json");
  await savePng(pngPath, atlas);
  const meta = {
    app: "Pixel Fish Animation Lab AI generator",
    version: "1.0",
    image: "fish.png",
    format: "RGBA8888",
    size: { w: fw * total, h: fh },
    scale: "1",
    frameTags: tagsMeta,
    frameKeys,
    layers: [{ name: "fish", opacity: 255, blendMode: "normal" }],
    sliceNotes:
      "One horizontal atlas. Tag local frame 0 = copy of base.png neutral rest. " +
      "Tags: idle1/2, swim1/2, turn1/2 (no idle3). Open fish.json → meta.frameTags.",
    sampleId,
    species: speciesName,
    resolution: `${fw}x${fh}`,
    frameWidth: fw,
    frameHeight: fh,
    frameCount: total,
    model: MODEL,
  };
  fs.writeFileSync(jsonPath, JSON.stringify({ frames, meta }, null, 2) + "\n", "utf8");
  console.log(`  wrote ${path.relative(ROOT, jsonPath)} tags=${tagsMeta.map((t) => t.name)}`);
}

/** @param {string} fish @returns {PoseFrame[]} */
function posePlan(fish) {
  void fish;
  /** @type {PoseFrame[]} */
  const frames = [
    { name: "idle1_0", tag: "idle1", local_i: 0, mode: "copy_base", delta: "= base (mouth CLOSED, neutral)", ref: "base" },
    {
      name: "idle1_1",
      tag: "idle1",
      local_i: 1,
      mode: "edit",
      delta: "Dorsal fin lifts 1–2px; mouth stays CLOSED; stay in place.",
      ref: "base",
    },
    {
      name: "idle1_2",
      tag: "idle1",
      local_i: 2,
      mode: "edit",
      delta: "Pectoral tip slightly down / gill cover micro-move; mouth CLOSED; stay in place.",
      ref: "base",
    },
    { name: "idle1_3", tag: "idle1", local_i: 3, mode: "copy_base", delta: "= base return (mouth CLOSED)", ref: "base" },
    { name: "idle2_0", tag: "idle2", local_i: 0, mode: "copy_base", delta: "= base, mouth CLOSED", ref: "base" },
    {
      name: "idle2_1",
      tag: "idle2",
      local_i: 1,
      mode: "edit",
      delta: "Lower jaw begins to open; soft living fin/breathing micro-motion OK.",
      ref: "base",
    },
    {
      name: "idle2_2",
      tag: "idle2",
      local_i: 2,
      mode: "edit",
      delta: "Mouth half-open; stay side-view RIGHT; soft micro-motion OK.",
      ref: "base",
    },
    {
      name: "idle2_3",
      tag: "idle2",
      local_i: 3,
      mode: "edit",
      delta: "Mouth at maximum open (still side-view RIGHT); soft micro-motion OK.",
      ref: "base",
    },
    {
      name: "idle2_4",
      tag: "idle2",
      local_i: 4,
      mode: "edit",
      delta: "Mouth closing mid-way; stay in place.",
      ref: "base",
    },
    { name: "idle2_5", tag: "idle2", local_i: 5, mode: "copy_base", delta: "= base, mouth CLOSED", ref: "base" },
    { name: "swim1_0", tag: "swim1", local_i: 0, mode: "copy_base", delta: "= base (no wag yet)", ref: "base" },
    {
      name: "swim1_1",
      tag: "swim1",
      local_i: 1,
      mode: "edit",
      delta:
        "CHANGE POSE: redraw whole fish as cruise swim — mild S-curve, mid-body " +
        "bows slightly DOWN while peduncle/caudal tip shift UP (~10–15% body height). " +
        "Head stays facing RIGHT with slight counter-tilt. Continuous spine; no " +
        "hinged/detached tail. Must look different from rest; smaller than swim2.",
      ref: "base",
    },
    {
      name: "swim1_2",
      tag: "swim1",
      local_i: 2,
      mode: "edit",
      delta:
        "CHANGE POSE: peak gentle cruise S — stronger connected arch than prior mid " +
        "stroke; caudal tip higher UP; mid-body opposite bow. Whole fish redrawn as " +
        "one silhouette. Propulsive swim, not rest/idle; still milder than deep wag.",
      ref: "base",
    },
    {
      name: "swim1_3",
      tag: "swim1",
      local_i: 3,
      mode: "edit",
      delta:
        "CHANGE POSE: opposite cruise stroke — mild reverse S, mid-body bows slightly " +
        "UP, peduncle/caudal tip shift DOWN (~10–15% body height). Continuous spine; " +
        "cohesive head/body/tail; clearly swimming; smaller than swim2.",
      ref: "base",
    },
    {
      name: "swim1_4",
      tag: "swim1",
      local_i: 4,
      mode: "edit",
      delta:
        "Returning cruise from prior down-stroke: softer reverse S, caudal mid-down, " +
        "body almost leveling but still a swim silhouette (not straight rest). " +
        "Connected whole fish; no tail-only hinge.",
      ref: "prev",
    },
    { name: "swim1_5", tag: "swim1", local_i: 5, mode: "copy_base", delta: "= base return", ref: "base" },
    { name: "swim2_0", tag: "swim2", local_i: 0, mode: "copy_base", delta: "= base (no wag yet)", ref: "base" },
    {
      name: "swim2_1",
      tag: "swim2",
      local_i: 1,
      mode: "edit",
      delta: "STRONG caudal UP + pronounced S. Motion must read larger than cruise.",
      ref: "base",
    },
    {
      name: "swim2_2",
      tag: "swim2",
      local_i: 2,
      mode: "edit",
      delta: "EXTREME caudal UP, deep body arch. LARGER than swim1.",
      ref: "base",
    },
    {
      name: "swim2_3",
      tag: "swim2",
      local_i: 3,
      mode: "edit",
      delta: "STRONG caudal DOWN, opposite deep S. LARGER than swim1.",
      ref: "base",
    },
    {
      name: "swim2_4",
      tag: "swim2",
      local_i: 4,
      mode: "edit",
      delta: "Caudal mid-down returning from DEEP stroke.",
      ref: "base",
    },
    { name: "swim2_5", tag: "swim2", local_i: 5, mode: "copy_base", delta: "= base return", ref: "base" },
    { name: "turn1_0", tag: "turn1", local_i: 0, mode: "copy_base", delta: "= base, facing RIGHT", ref: "base" },
    {
      name: "turn1_1",
      tag: "turn1",
      local_i: 1,
      mode: "edit",
      delta: "SE three-quarter toward camera; light foreshorten; small bank only.",
      ref: "prev",
    },
    {
      name: "turn1_2",
      tag: "turn1",
      local_i: 2,
      mode: "edit",
      delta: "FRONT view head-on; small bank only; not rolled.",
      ref: "prev",
    },
    {
      name: "turn1_3",
      tag: "turn1",
      local_i: 3,
      mode: "edit",
      delta: "SW three-quarter; continuing standard yaw; small bank only.",
      ref: "prev",
    },
    {
      name: "turn1_4",
      tag: "turn1",
      local_i: 4,
      mode: "edit",
      delta: "LEFT-facing exit rest: head LEFT, tail RIGHT, body level, mouth CLOSED, fins relaxed.",
      ref: "prev",
    },
    { name: "turn2_0", tag: "turn2", local_i: 0, mode: "copy_base", delta: "= base, facing RIGHT", ref: "base" },
    {
      name: "turn2_1",
      tag: "turn2",
      local_i: 1,
      mode: "edit",
      delta: "SE three-quarter with HEAVY dorsal lean / bank toward camera.",
      ref: "prev",
    },
    {
      name: "turn2_2",
      tag: "turn2",
      local_i: 2,
      mode: "edit",
      delta: "Near head-on but rolled/tilted; dorsal offset; banked tight roll.",
      ref: "prev",
    },
    {
      name: "turn2_3",
      tag: "turn2",
      local_i: 3,
      mode: "edit",
      delta: "Rolling out to SW three-quarter; still heavily tilted/banked.",
      ref: "prev",
    },
    {
      name: "turn2_4",
      tag: "turn2",
      local_i: 4,
      mode: "edit",
      delta: "LEFT-facing exit rest (same as turn1 end): level, mouth CLOSED, head LEFT.",
      ref: "prev",
    },
  ];
  if (frames.length !== ATLAS_FRAME_COUNT) {
    throw new Error(`pose_plan length ${frames.length} != ${ATLAS_FRAME_COUNT}`);
  }
  return frames;
}

/** @param {string} rawDir */
function ensureLegacyAliases(rawDir) {
  for (const [oldName, newName] of Object.entries(LEGACY_ALIASES)) {
    const src = path.join(rawDir, `${oldName}.png`);
    const dst = path.join(rawDir, `${newName}.png`);
    if (fs.existsSync(src) && fs.statSync(src).isFile() && !fs.existsSync(dst)) {
      fs.copyFileSync(src, dst);
      console.log(`  aliased ${oldName}.png → ${newName}.png`);
    }
  }
}

/** @param {ReturnType<typeof parseCliArgs>} args */
function resolveSpecies(args) {
  const key = args.species.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(SPECIES_PRESETS, key) && !args.promptExtra && !args.sampleId) {
    const [name, sampleId, style] = SPECIES_PRESETS[key];
    return [name, sampleId, style];
  }
  if (Object.prototype.hasOwnProperty.call(SPECIES_PRESETS, key)) {
    const [name, defaultId, style0] = SPECIES_PRESETS[key];
    const sampleId = args.sampleId || defaultId;
    let style = style0;
    if (args.promptExtra) style = genericBaseStyle(name, args.promptExtra);
    return [name, sampleId, style];
  }
  const name = args.species.trim();
  return [name, args.sampleId || `${slugify(name)}-ai`, genericBaseStyle(name, args.promptExtra)];
}

/** @param {string} token */
function parseResolutionToken(token) {
  const cleaned = token.trim().toLowerCase().replace(/×/g, "x");
  const m = cleaned.match(/^(\d+)x(\d+)$/);
  if (!m) {
    throw new Error(`invalid resolution ${JSON.stringify(token)}; expected WxH like 96x48`);
  }
  return /** @type {[number, number]} */ ([Number(m[1]), Number(m[2])]);
}

/** @param {ReturnType<typeof parseCliArgs>} args */
function resolveResolutions(args) {
  if (args.allResolutions) return ALL_RESOLUTIONS.map(([w, h]) => /** @type {[number, number]} */ ([w, h]));
  /** @type {string[]} */
  const tokens = [];
  if (args.resolution?.length) tokens.push(...args.resolution);
  const env = (process.env.FISH_ATLAS_RESOLUTION || "").trim();
  if (env) tokens.push(env);
  if (!tokens.length) tokens.push("96x48");
  /** @type {[number, number][]} */
  const out = [];
  const seen = new Set();
  for (const token of tokens) {
    const pair = parseResolutionToken(token);
    const key = `${pair[0]}x${pair[1]}`;
    const allowed = ALL_RESOLUTIONS.some(([w, h]) => w === pair[0] && h === pair[1]);
    if (!allowed) {
      console.error(
        `ERROR: unsupported resolution ${JSON.stringify(token)}; ` +
          `allowed: ${ALL_RESOLUTIONS.map(([w, h]) => `${w}x${h}`).join(", ")}`,
      );
      process.exit(1);
    }
    if (!seen.has(key)) {
      seen.add(key);
      out.push(pair);
    }
  }
  return out;
}

function parseCliArgs(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    options: {
      species: { type: "string", default: "bass" },
      "sample-id": { type: "string" },
      "prompt-extra": { type: "string" },
      "from-reference": { type: "boolean", default: false },
      "reuse-raw": { type: "boolean", default: true },
      "no-reuse-raw": { type: "boolean", default: false },
      "only-missing": { type: "boolean", default: false },
      resolution: { type: "string", multiple: true },
      "all-resolutions": { type: "boolean", default: false },
      "list-presets": { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      "assemble-only": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });
  return {
    species: values.species ?? "bass",
    sampleId: values["sample-id"] ?? null,
    promptExtra: values["prompt-extra"] ?? null,
    fromReference: Boolean(values["from-reference"]),
    reuseRaw: Boolean(values["reuse-raw"]),
    noReuseRaw: Boolean(values["no-reuse-raw"]),
    onlyMissing: Boolean(values["only-missing"]),
    resolution: values.resolution ?? null,
    allResolutions: Boolean(values["all-resolutions"]),
    listPresets: Boolean(values["list-presets"]),
    dryRun: Boolean(values["dry-run"]),
    assembleOnly: Boolean(values["assemble-only"]),
    help: Boolean(values.help),
  };
}

/**
 * @param {string} speciesName
 * @param {string} sampleId
 * @param {string} baseStyle
 * @param {{
 *   fromReference: boolean,
 *   reuseRaw: boolean,
 *   dryRun: boolean,
 *   assembleOnly: boolean,
 *   resolutions?: [number, number][] | null,
 * }} opts
 */
async function runGeneration(speciesName, sampleId, baseStyle, opts) {
  const {
    fromReference,
    reuseRaw,
    dryRun,
    assembleOnly,
    resolutions = null,
  } = opts;
  RESOLUTIONS = resolutions?.length
    ? resolutions.map(([w, h]) => /** @type {[number, number]} */ ([w, h]))
    : ALL_RESOLUTIONS.map(([w, h]) => /** @type {[number, number]} */ ([w, h]));

  const rawDir = path.join(ROOT, "scripts", `_ai_${sampleId}_raw`);
  const outRoot = path.join(ROOT, "assets", sampleId);
  const plan = posePlan(speciesName);

  console.log(`species=${JSON.stringify(speciesName)} sample_id=${JSON.stringify(sampleId)} frames=${plan.length}`);
  console.log(`atlas frames=${ATLAS_FRAME_COUNT} → fish.png + fish.json`);
  console.log(`resolutions: ${RESOLUTIONS.map(([w, h]) => `${w}x${h}`).join(", ")}`);
  console.log(
    "tags: " +
      ATLAS_TAGS.map((t) => t.id).join(",") +
      ` (idle=${IDLE_SHEET_FRAMES} swim=${SWIM_SHEET_FRAMES} turn=${TURN_SHEET_FRAMES})`,
  );
  const copyN = plan.filter((f) => f.mode === "copy_base").length;
  const editN = plan.filter((f) => f.mode === "edit").length;
  console.log(`anchors: copy_base=${copyN} edit=${editN}`);

  if (dryRun) {
    for (const frame of plan) {
      let marker;
      if (frame.mode === "copy_base") marker = "COPY";
      else if (frame.tag === "swim1" && frame.mode === "edit") {
        marker = frame.ref === "prev" ? "EDIT←prev" : "EDIT2P←base";
      } else {
        marker = `EDIT←${frame.ref}`;
      }
      console.log(`  ${frame.name.padEnd(10)} ${marker.padEnd(10)} ${frame.delta.slice(0, 60)}`);
    }
    return;
  }

  fs.mkdirSync(rawDir, { recursive: true });
  fs.mkdirSync(outRoot, { recursive: true });
  ensureLegacyAliases(rawDir);

  const basePath = path.join(rawDir, "base.png");
  /** @type {RgbaImage|null} */
  let base = null;

  if (!assembleOnly) {
    const ref = fromReference ? await findReference(sampleId) : null;
    console.log("== Base ==");
    if (reuseRaw && fs.existsSync(basePath) && ref == null) {
      base = await loadRgba(basePath);
      console.log(`  reuse ${path.relative(ROOT, basePath)}`);
    } else if (ref != null) {
      base = ref;
      await savePng(basePath, base);
    } else if (fs.existsSync(basePath)) {
      base = await loadRgba(basePath);
      console.log(`  keep existing ${path.relative(ROOT, basePath)} (pose regen)`);
    } else {
      const basePrompt =
        `${baseStyle} Straight side orthographic view, fish facing RIGHT, ` +
        "mouth CLOSED, neutral fins, centered, filling most of the frame. " +
        "Single sprite only. Flat solid pure magenta #FF00FF background.";
      base = await generate(basePrompt);
      await savePng(basePath, base);
    }

    if (base == null) throw new Error("base image missing");
    /** @type {Record<string, RgbaImage>} */
    const prevByTag = {};
    for (const frame of plan) {
      const outPath = path.join(rawDir, `${frame.name}.png`);
      if (reuseRaw && fs.existsSync(outPath)) {
        console.log(`== ${frame.name} == (reuse)`);
        prevByTag[frame.tag] = await loadRgba(outPath);
        continue;
      }
      if (frame.mode === "copy_base") {
        console.log(`== ${frame.name} == (copy base.png)`);
        await savePng(outPath, base);
        prevByTag[frame.tag] = base;
        continue;
      }
      console.log(`== ${frame.name} ==`);
      /** @type {RgbaImage} */
      let framed;
      if (frame.tag === "swim1" && frame.mode === "edit") {
        framed = await editSwim1Cruise(base, speciesName, frame.local_i, {
          prev: prevByTag[frame.tag] ?? null,
        });
      } else {
        const src =
          frame.ref === "prev" && Object.prototype.hasOwnProperty.call(prevByTag, frame.tag)
            ? prevByTag[frame.tag]
            : base;
        const prompt = buildEditPrompt(speciesName, frame);
        framed = await edit(src, prompt);
      }
      await savePng(outPath, framed);
      prevByTag[frame.tag] = framed;
    }
  }

  /** @type {Record<string, RgbaImage>} */
  const rawByName = {};
  /** @type {string[]} */
  const missing = [];
  for (const frame of plan) {
    const p = path.join(rawDir, `${frame.name}.png`);
    if (!fs.existsSync(p)) {
      missing.push(frame.name);
      continue;
    }
    rawByName[frame.name] = await loadRgba(p);
  }
  if (missing.length) {
    console.error(`ERROR: missing raw frames: ${JSON.stringify(missing)}`);
    process.exit(1);
  }

  const orderedNames = plan.map((f) => f.name);
  if (orderedNames.length !== ATLAS_FRAME_COUNT) {
    throw new Error(`ordered names ${orderedNames.length} != ${ATLAS_FRAME_COUNT}`);
  }

  /** @type {[string, number, number][]} */
  const tagFrameMeta = [];
  for (const tag of ATLAS_TAGS) {
    for (let i = 0; i < tag.frames; i++) {
      tagFrameMeta.push([tag.id, i, tag.duration]);
    }
  }
  if (tagFrameMeta.length !== orderedNames.length) {
    throw new Error("tag_frame_meta length mismatch");
  }

  const meta = {
    model: MODEL,
    species: speciesName,
    sampleId,
    layout: "Aseprite atlas fish.png + fish.json (meta.frameTags)",
    pipeline: "pose-redesign-v1",
    neutral: {
      sharedLocalFrame: 0,
      notes:
        "Anchor frames (tag local 0 and idle/swim return-to-rest) copy base.png; " +
        "turn* last = left-facing exit rest (AI edit). Magenta chroma + chroma_key. " +
        "swim1 mids = AI two-pass cruise (base=identity only; no warp_base); " +
        "swim1_4 softens from prior down-stroke.",
    },
    tags: ATLAS_TAGS.map((t) => {
      /** @type {Record<string, unknown>} */
      const entry = {
        id: t.id,
        frameCount: t.frames,
        duration: t.duration,
        label: t.label ?? t.id,
      };
      if ("mouth" in t) entry.mouth = t.mouth;
      return entry;
    }),
    frameModes: Object.fromEntries(plan.map((f) => [f.name, f.mode])),
    resolutions: RESOLUTIONS.map(([w, h]) => `${w}x${h}`),
  };

  console.log("== Assemble Aseprite atlas (fish.png + fish.json) ==");
  for (const [fw, fh] of RESOLUTIONS) {
    const resDir = path.join(outRoot, `${fw}x${fh}`);
    /** @type {[string, number, RgbaImage, number][]} */
    const fittedRows = [];
    for (let i = 0; i < orderedNames.length; i++) {
      const name = orderedNames[i];
      const [tag, localI, duration] = tagFrameMeta[i];
      const faceRight = tag.startsWith("idle") || tag.startsWith("swim");
      fittedRows.push([
        tag,
        localI,
        await fitFrame(rawByName[name], fw, fh, { face_right: faceRight }),
        duration,
      ]);
    }
    await writeAsepriteAtlas(resDir, fittedRows, {
      fw,
      fh,
      sampleId,
      speciesName,
    });
    for (const legacy of ["idle-sheet.png", "swim-sheet.png", "turn-sheet.png"]) {
      const lp = path.join(resDir, legacy);
      if (path.basename(lp) === "base.png") continue;
      if (fs.existsSync(lp) && fs.statSync(lp).isFile()) {
        fs.unlinkSync(lp);
        console.log(`  removed ${path.relative(ROOT, lp)}`);
      }
    }
  }

  const metaPath = path.join(outRoot, "generation-meta.json");
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + "\n", "utf8");
  console.log(`  wrote ${path.relative(ROOT, metaPath)}`);

  const keptBase = path.join(rawDir, "base.png");
  if (fs.existsSync(keptBase) && fs.statSync(keptBase).isFile()) {
    console.log(`  retained ${path.relative(ROOT, keptBase)}`);
  } else if (!assembleOnly) {
    console.error(`ERROR: expected retained ${path.relative(ROOT, keptBase)} missing`);
    process.exit(1);
  }
  console.log("DONE");
}

async function main(argv = process.argv.slice(2)) {
  let args;
  try {
    args = parseCliArgs(argv);
  } catch (err) {
    console.error(String(err?.message || err));
    process.exit(2);
  }
  if (args.help) {
    console.log(
      "Usage: generate-ai-fish-sheets.mjs [--species bass] [--sample-id ID] " +
        "[--resolution WxH] [--all-resolutions] [--from-reference] [--reuse-raw|--no-reuse-raw] " +
        "[--only-missing] [--assemble-only] [--dry-run] [--list-presets]",
    );
    return;
  }
  if (args.listPresets) {
    for (const [key, [name, sampleId]] of Object.entries(SPECIES_PRESETS)) {
      console.log(`  ${key.padEnd(12)} → ${name}  (sample-id=${sampleId})`);
    }
    return;
  }
  const fromRef =
    args.fromReference || ["bass", "trout"].includes(args.species.trim().toLowerCase());
  let reuse = !args.noReuseRaw;
  if (args.onlyMissing) reuse = true;
  const [name, sampleId, style] = resolveSpecies(args);
  const resolutions = resolveResolutions(args);
  await runGeneration(name, sampleId, style, {
    fromReference: fromRef,
    reuseRaw: reuse,
    dryRun: args.dryRun,
    assembleOnly: args.assembleOnly,
    resolutions,
  });
}

const isDirect =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirect) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
