# Pixel Fish Animation Lab

Isolated Expo playground for validating **pixel fish** sprite size, frame counts, FPS, multi-resolution sheets, facing, stance/action motion, free aquarium autonomy, and nearest-neighbor scaling in React Native / Expo. No backend, DB, auth, or fishing-record integration. Production `src/app` is untouched.

## Purpose

Answer whether a sheet-based pipeline (stance Idle/Swim + action Turn) feels right on device across resolutions and facing directions, whether a free aquarium with autonomous motion works from the same clips, and whether a future AI-generated fish can plug into the same `FishSprite` + `AnimationClip` + player path.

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

| Clip | Kind | Frames | Sheet indices | Default FPS | Loop |
| --- | --- | --- | --- | --- | --- |
| Idle | stance 常駐 | 4 | 0–3 | 8 | yes |
| Swim | stance 常駐 | 6 | 4–9 | 10 (~100 ms/frame) | yes |
| Turn | action 一般 | 5 | 10–14 | 8 (+ optional `frameDuration`) | no |

Turn sequence: right → SE → front → SW → left. Same frame counts for all samples.

**Facing:** sheets are authored facing **right**. Lab **Left / Right** flips the player with `scaleX: -1` (nearest-neighbor friendly; no duplicate sheets).

**Stance / action:** Idle & Swim are mutually switchable stances (default Idle). Turn is a one-shot action — while it plays, further actions are ignored; stance taps are queued until Turn ends; Turn flips facing on complete, then resumes the current (or queued) stance. Register new poses in `LAB_STANCES` / `LAB_ACTIONS` with `kind: "stance" | "action"`.

**Neutral handoff:** every clip’s `neutralLocalFrame` (default **0**) is the shared rest pose (authored as sheet frame 0 / idle0). Before stance↔stance or starting an action, the lab waits until the current clip lands on that frame (e.g. finish the swim tail cycle back to swim0) so Swim→Turn is never mid-wag. AI sheets: swim0/swim5/turn0 match idle0; turn4 is the left-facing exit rest.

Metadata: `src/data/fish-sheet.ts`. Types: `src/types/entities.ts`.

## How to start

```bash
cd experiments/pixel-fish-animation
npm install
npm start
# then press w / i / a, or scan the QR with Expo Go
```

Scripts: `npm run web` · `npm run typecheck` · `npm run generate-sheet` · `npm run generate-ai-fish` · `npm run generate-ai-bass`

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

## Modes

Top tabs: **Playground** (`/`) · **Aquarium** (`/aquarium`)

### Playground UI

- **Fish sample:** Teal / Bass 大嘴黑鱸 / Bass AI / Trout AI
- **Resolution:** 32×16 / 48×24 / 64×32 / 96×48
- **Facing:** ← Left / Right → (`scaleX` mirror)
- **Stance 常駐:** Idle / Swim (default Idle; switches settle to neutral first)
- **Action 一般:** Turn (settles stance to neutral, then plays; locked while pending/playing)
- FPS: 6 / 8 / 10 / 12
- Scale: 4× / 6× / 8× / 12× (auto-caps a bit when picking large canvases)
- Play / Pause / Restart

### Aquarium (Free mode)

Fully autonomous fish in a simple 2D tank — no manual stance/action controls. Cruises, occasional speed bursts, short idles, turns at walls or randomly, using Idle/Swim/Turn + neutral handoffs. Swim anim FPS scales with horizontal speed (cruise baseline 10; burst faster; idle slower). Sample/resolution chips only. Default sample: Bass AI.

## Runtime sheet usage

`SpritePlayer` clips a horizontal strip:

1. Viewport = `frameWidth × scale` × `frameHeight × scale`, `overflow: "hidden"`.
2. Sheet drawn scaled; `translateX = -sheetFrame * frameWidth * scale`.
3. Optional outer `scaleX: -1` when facing left.
4. `useSpriteAnimation` advances the active stance or action clip with `setTimeout` (`onComplete` for actions).
5. Sample/resolution change picks another `FishSprite` via `getSprite(sample, resolution)`.

## Nearest-neighbor

- Integer lab scales.
- Web: `imageRendering: "pixelated"`.
- Native: integer scale + `expo-image` `contentFit="fill"` / `transition={0}`; Skia may still be needed for perfect GPU NN.
- Facing flip uses `scaleX` only (no resampling of the sheet).

## How to add a sample or resolution

1. Generate or drop PNG strips under `assets/<sample>/` (AI: `npm run generate-ai-fish -- --species …`).
2. Register sheets in `src/data/fish-sheet.ts` (`FishSample.sprites` + `fishSamples`).
3. Extend `LabSampleId` / lab control chips if needed.

## Isolation

Own `package.json` under `experiments/pixel-fish-animation/`. Root `tsconfig.json` **excludes** `experiments/`.
