# Pixel Fish Animation Lab

Isolated Expo playground for validating **pixel fish** sprite size, frame counts, FPS, multi-resolution sheets, and nearest-neighbor scaling in React Native / Expo. No backend, DB, auth, or fishing-record integration. Production `src/app` is untouched.

## Purpose

Answer whether a sheet-based pipeline (Idle / Swim / Turn) feels right on device across resolutions, and whether a future AI-generated fish can plug into the same `FishSprite` + `AnimationClip` + player path.

## Samples

| Id | Name | Notes |
| --- | --- | --- |
| `teal` | Teal (placeholder) | Original simple fictional fish (procedural) |
| `bass` | Largemouth bass / 大嘴黑鱸 | Procedural detail: mottling, large jaw, dual dorsal |
| `bass-ai` | Bass AI (Grok) | `grok-imagine-image-2.0` pixel-art sheets (chroma-keyed) |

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
AI bass: `scripts/generate-ai-bass-sheets.py` (needs `XAI_API_KEY`, pillow).

| Clip | Frames | Sheet indices | Default FPS | Loop |
| --- | --- | --- | --- | --- |
| Idle | 4 | 0–3 | 8 | yes |
| Swim | 6 | 4–9 | 10 (~100 ms/frame) | yes |
| Turn | 5 | 10–14 | 8 (+ optional `frameDuration`) | no |

Turn sequence: right → SE → front → SW → left. Same frame counts for all samples.

Metadata: `src/data/fish-sheet.ts`. Types: `src/types/entities.ts`.

## How to start

```bash
cd experiments/pixel-fish-animation
npm install
npm start
# then press w / i / a, or scan the QR with Expo Go
```

Scripts: `npm run web` · `npm run typecheck` · `npm run generate-sheet` · `npm run generate-ai-bass`

## Lab UI

- **Fish sample:** Teal / Bass 大嘴黑鱸 / Bass AI  
- **Resolution:** 32×16 / 48×24 / 64×32 / 96×48  
- Animation: Idle / Swim / Turn  
- FPS: 6 / 8 / 10 / 12  
- Scale: 4× / 6× / 8× / 12× (auto-caps a bit when picking large canvases)  
- Play / Pause / Restart  

## Runtime sheet usage

`SpritePlayer` clips a horizontal strip:

1. Viewport = `frameWidth × scale` × `frameHeight × scale`, `overflow: "hidden"`.  
2. Sheet drawn scaled; `translateX = -sheetFrame * frameWidth * scale`.  
3. `useSpriteAnimation` advances with `setTimeout` (loop + restart).  
4. Sample/resolution change picks another `FishSprite` via `getSprite(sample, resolution)`.

## Nearest-neighbor

- Integer lab scales.  
- Web: `imageRendering: "pixelated"`.  
- Native: integer scale + `expo-image` `contentFit="fill"` / `transition={0}`; Skia may still be needed for perfect GPU NN.

## How to add a sample or resolution

1. Add PNG strips under `assets/<sample>/` (or extend a generator script).  
2. Register sheets in `src/data/fish-sheet.ts` (`FishSample.sprites`).  
3. Extend `LabSampleId` / lab control chips.

## Isolation

Own `package.json` under `experiments/pixel-fish-animation/`. Root `tsconfig.json` **excludes** `experiments/`.
