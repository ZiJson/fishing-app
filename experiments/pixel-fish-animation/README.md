# Pixel Fish Animation Lab

Isolated Expo playground for validating **pixel fish** sprite size, frame counts, FPS, multi-resolution sheets, facing, chained clips, and nearest-neighbor scaling in React Native / Expo. No backend, DB, auth, or fishing-record integration. Production `src/app` is untouched.

## Purpose

Answer whether a sheet-based pipeline (Idle / Swim / Turn + combos) feels right on device across resolutions and facing directions, and whether a future AI-generated fish can plug into the same `FishSprite` + `AnimationClip` + player path.

## Samples

| Id | Name | Notes |
| --- | --- | --- |
| `teal` | Teal (placeholder) | Original simple fictional fish (procedural) |
| `bass` | Largemouth bass / 大嘴黑鱸 | Procedural detail: mottling, large jaw, dual dorsal |
| `bass-ai` | Bass AI (Grok) | `grok-imagine-image-2.0` pixel-art sheets (chroma-keyed) |
| `trout-ai` | Trout AI (Grok) | Second AI species via `generate-ai-fish -- --species trout` |

## Resolutions

Every sample ships a sheet at each size (same 15-frame clip map):

| Id | Frame canvas | Sheet (15× row) |
| --- | --- | --- |
| `32x16` | 32×16 | 480×16 |
| `48x24` | 48×24 (lab default) | 720×24 |
| `64x32` | 64×32 | 960×32 |
| `96x48` | 96×48 | 1440×48 |

Paths: `assets/<sample>/fish-<W>x<H>.png`  
Legacy: `assets/fish.png` = teal 48×24 (first-lab path).

## Shared animation map

Procedural teal/bass: `scripts/generate-sprite-sheet.py` (pure Python, no PIL).  
AI fish (any species): `scripts/generate-ai-fish-sheets.py` (needs `XAI_API_KEY`, pillow).  
Bass alias: `scripts/generate-ai-bass-sheets.py` → `--species bass`.

| Clip | Frames | Sheet indices | Default FPS | Loop |
| --- | --- | --- | --- | --- |
| Idle | 4 | 0–3 | 8 | yes |
| Swim | 6 | 4–9 | 10 (~100 ms/frame) | yes |
| Turn | 5 | 10–14 | 8 (+ optional `frameDuration`) | no |

Turn sequence: right → SE → front → SW → left. Same frame counts for all samples.

**Facing:** sheets are authored facing **right**. Lab **Left / Right** flips the player with `scaleX: -1` (nearest-neighbor friendly; no duplicate sheets).

**Combo chains:** mid-chain clips play once, then advance; the final clip uses its normal loop flag. Turn→Swim and Swim→Turn→Swim flip facing after turn so the next right-facing swim continues in the turn’s exit direction.

Metadata: `src/data/fish-sheet.ts`. Types: `src/types/entities.ts`.

## How to start

```bash
cd experiments/pixel-fish-animation
npm install
npm start
# then press w / i / a, or scan the QR with Expo Go
```

Scripts: `npm run web` · `npm run typecheck` · `npm run generate-catalog` · `npm run generate-sheet` · `npm run generate-ai-fish` · `npm run generate-ai-bass`

`generate-catalog` scans `assets/<sample>/fish-*.png` and writes `src/data/generated-sample-catalog.ts` (Metro needs static `require()` — no runtime folder discovery). It also runs via `prestart` / `preweb`.

### AI species generator

```bash
# Built-in presets
npm run generate-ai-fish -- --list-presets
npm run generate-ai-fish -- --species bass          # → assets/bass-ai/
npm run generate-ai-fish -- --species trout         # → assets/trout-ai/

# Free-form species
npm run generate-ai-fish -- --species "bluegill" --sample-id bluegill-ai \
  --prompt-extra "olive body, dark vertical bars, large dark opercular spot"

# Alias (same as --species bass)
npm run generate-ai-bass
```

Requires env `XAI_API_KEY`. Raw intermediates: `scripts/_ai_<sample-id>_raw/` (gitignored).

## Lab UI

- **Fish sample:** dynamic chips from whatever `assets/<id>/` folders have a full sheet set
- **Resolution:** 32×16 / 48×24 / 64×32 / 96×48
- **Facing:** ← Left / Right → (`scaleX` mirror)
- **Animation:** Idle / Swim / Turn
- **Combo chain:** Turn → Swim · Idle → Swim · Swim → Turn → Swim
- FPS: 6 / 8 / 10 / 12
- Scale: 4× / 6× / 8× / 12× (auto-caps a bit when picking large canvases)
- Play / Pause / Restart

## Runtime sheet usage

`SpritePlayer` clips a horizontal strip:

1. Viewport = `frameWidth × scale` × `frameHeight × scale`, `overflow: "hidden"`.
2. Sheet drawn scaled; `translateX = -sheetFrame * frameWidth * scale`.
3. Optional outer `scaleX: -1` when facing left.
4. `useSpriteAnimation` advances across one or more clips with `setTimeout`.
5. Sample/resolution change picks another `FishSprite` via `getSprite(sample, resolution)`.

## Nearest-neighbor

- Integer lab scales.
- Web: `imageRendering: "pixelated"`.
- Native: integer scale + `expo-image` `contentFit="fill"` / `transition={0}`; Skia may still be needed for perfect GPU NN.
- Facing flip uses `scaleX` only (no resampling of the sheet).

## How to add a sample or resolution

1. Generate or drop PNG strips under `assets/<sample>/fish-{32x16,48x24,64x32,96x48}.png` (AI: `npm run generate-ai-fish -- --species …`).
2. Run `npm run generate-catalog` (or just `npm start` — `prestart` regenerates). Lab chips update from the scan; no hand-edited sample list.
3. Optional: add a display override in `scripts/generate-sample-catalog.py` `DISPLAY`, or ship `generation-meta.json` with a `species` field.

## Isolation

Own `package.json` under `experiments/pixel-fish-animation/`. Root `tsconfig.json` **excludes** `experiments/`.
