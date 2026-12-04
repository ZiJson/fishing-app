# Pixel Fish Animation Lab

Isolated Expo playground for validating **pixel fish** sprite size, frame counts, FPS, multi-resolution sheets, facing, stance/action motion, free aquarium autonomy, and nearest-neighbor scaling in React Native / Expo. No backend, DB, auth, or fishing-record integration. Production `src/app` is untouched.

## Purpose

Answer whether a **per-action sheet** pipeline (stance Idle/Swim + action Turn) feels right on device across resolutions and facing directions, whether a free aquarium with autonomous motion works from the same clips, and whether AI-generated fish plug into the same `ActionSheet` + `AnimationClip` + player path.

## Samples

| Id | Name | Notes |
| --- | --- | --- |
| `bass-ai` | Bass AI (Grok) | Largemouth bass / 大嘴黑鱸 — per-action AI sheets |
| `trout-ai` | Trout AI (Grok) | Rainbow trout — per-action AI sheets |
| `shark-ai` | Shark AI (Grok) | Reef shark — per-action AI sheets |

Procedural teal/bass samples were removed; regenerate AI art with `generate-ai-fish`.

## Asset layout (per-action sheets)

```
assets/<sample-id>/<W>x<H>/
  idle-sheet.png   # packed idle variants (idle1 + idle2 + idle3)
  swim-sheet.png
  turn-sheet.png
```

| Id | Frame canvas |
| --- | --- |
| `32x16` | 32×16 |
| `48x24` | 48×24 (lab default) |
| `64x32` | 64×32 |
| `96x48` | 96×48 |

### Pose variant packing (≥2 per action)

| Sheet | Variant | Indices | Frames | Notes |
| --- | --- | --- | --- | --- |
| idle-sheet | idle1 | 0–3 | 4 | mouth closed |
| idle-sheet | idle2 | 4–9 | 6 | mouth open-close |
| idle-sheet | idle3 | 10–13 | 4 | fin flick, mouth closed |
| swim-sheet | swim1 | 0–5 | 6 | cruise S-curve |
| swim-sheet | swim2 | 6–11 | 6 | deep / aggressive wag |
| turn-sheet | turn1 | 0–4 | 5 | standard SE→front→SW |
| turn-sheet | turn2 | 5–9 | 5 | banked / tight roll |

Playground exposes pose-variant chips for the active stance and for Turn.

## Shared animation map

AI fish: `scripts/generate-ai-fish-sheets.py` (needs `XAI_API_KEY`, pillow).

| Clip | Kind | Sheet | Frames | Default FPS | Loop |
| --- | --- | --- | --- | --- | --- |
| Idle 1/2/3 | stance 常駐 | idle-sheet | 4 / 6 / 4 | 8 | yes |
| Swim 1/2 | stance 常駐 | swim-sheet | 6 / 6 | 10 / 12 | yes |
| Turn 1/2 | action 一般 | turn-sheet | 5 / 5 | 8 / 9 (+ `frameDuration`) | no |

Turn sequence: right → SE → front → SW → left.

**Facing:** sheets are authored facing **right**. Lab **Left / Right** flips the player with `scaleX: -1`.

**Stance / action:** Idle & Swim are mutually switchable stances (default Swim). Entering Idle picks a random idle1/2/3 variant. Turn is a one-shot action — while it plays, further actions are ignored; stance taps are queued until Turn ends; Turn flips facing on complete, then resumes the current (or queued) stance.

**Neutral handoff:** every clip/variant’s `neutralLocalFrame` (default **0**) is the shared rest pose. Before stance↔stance or starting an action, the lab waits until the current clip lands on that frame so Swim→Turn is never mid-wag. AI sheets: each action/variant local frame 0 matches master rest; swim last returns to rest; turn last is left-facing exit rest.

Metadata: `src/data/fish-sheet.ts`. Types: `src/types/entities.ts`.

## How to start

```bash
cd experiments/pixel-fish-animation
npm install
npm start
# then press w / i / a, or scan the QR with Expo Go
```

Scripts: `npm run web` · `npm run typecheck` · `npm run generate-ai-fish`

### AI species generator

```bash
npm run generate-ai-fish -- --list-presets
npm run generate-ai-fish -- --species bass --from-reference   # → assets/bass-ai/
npm run generate-ai-fish -- --species trout --from-reference  # → assets/trout-ai/
npm run generate-ai-fish -- --species shark                   # → assets/shark-ai/

# Free-form species
npm run generate-ai-fish -- --species "bluegill" --sample-id bluegill-ai \
  --prompt-extra "olive body, dark vertical bars, large dark opercular spot"
```

Requires env `XAI_API_KEY`. Raw intermediates: `scripts/_ai_<sample-id>_raw/` (gitignored). Bass/trout default to `--from-reference` when prior raw/legacy art exists.

## Modes

Top tabs: **Playground** (`/`) · **Aquarium** (`/aquarium`)

### Playground UI

- **Fish sample:** Bass AI / Trout AI / Shark AI
- **Resolution:** 32×16 / 48×24 / 64×32 / 96×48
- **Facing:** ← Left / Right → (`scaleX` mirror)
- **Stance 常駐:** Idle / Swim (switches settle to neutral first)
- **Pose 變體:** Idle 1–3 · Swim 1–2 · Turn 1–2 (preview/switch any variant)
- **Action 一般:** Turn (uses selected turn variant; settles to neutral first; locked while pending/playing)
- FPS: 6 / 8 / 10 / 12
- Scale: 4× / 6× / 8× / 12× (auto-caps a bit when picking large canvases)
- Play / Pause / Restart

### Aquarium (Free mode)

Fully autonomous fish in a simple 2D tank — no manual stance/action controls. Cruises, occasional speed bursts, short idles (random idle variant), turns at walls or randomly, using Idle/Swim/Turn + neutral handoffs. Swim anim FPS scales with horizontal speed (cruise baseline 10; burst faster; idle slower). Sample/resolution chips only. Default sample: Bass AI.

## Runtime sheet usage

`SpritePlayer` clips a horizontal strip from the **active action sheet**:

1. Viewport = `frameWidth × scale` × `frameHeight × scale`, `overflow: "hidden"`.
2. Sheet drawn scaled; `translateX = -sheetFrame * frameWidth * scale`.
3. Optional outer `scaleX: -1` when facing left.
4. `useSpriteAnimation` advances the active stance or action clip with `setTimeout` (`onComplete` for actions).
5. Sample/resolution/action change picks the matching sheet via `getActionSheet(sample, resolution, action)`.

## Nearest-neighbor

- Integer lab scales.
- Web: `imageRendering: "pixelated"`.
- Native: integer scale + `expo-image` `contentFit="fill"` / `transition={0}`; Skia may still be needed for perfect GPU NN.
- Facing flip uses `scaleX` only (no resampling of the sheet).

## How to add a sample or resolution

1. Generate PNGs under `assets/<sample>/<W>x<H>/{idle,swim,turn}-sheet.png`.
2. Register sheets in `src/data/fish-sheet.ts` (`FishSample.sheets` + `fishSamples`).
3. Extend `LabSampleId` / lab control chips if needed.

## Isolation

Own `package.json` under `experiments/pixel-fish-animation/`. Root `tsconfig.json` **excludes** `experiments/`.
