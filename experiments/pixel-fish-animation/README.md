# Pixel Fish Animation Lab

Isolated Expo playground for **Aseprite JSON + PNG** fish atlases with a **custom controllable player** (no third-party sprite-sheet packages). Production `src/app` is untouched.

## Asset format (Aseprite)

One atlas per species × resolution:

```
assets/<sample-id>/<W>x<H>/
  fish.png    # horizontal atlas
  fish.json   # Aseprite hash export
```

Open `fish.json` → `meta.frameTags` to read pose tags (no code dig):

| Tag | Frames (atlas index) | Notes |
| --- | --- | --- |
| `idle1` | 0–3 | mouth closed, alive micro-motion |
| `idle2` | 4–9 | stay-in-place idle with mouth cycle |
| `swim1` | 10–15 | small cruise S-curve |
| `swim2` | 16–21 | deep / aggressive wag |
| `turn1` | 22–26 | standard SE→front→SW |
| `turn2` | 27–31 | banked / tight roll |

Local frame **0** of every tag = shared neutral rest (copy of `base.png`). No `idle3`.

**AI gen** writes the atlas directly (magenta `#FF00FF` chroma prompts + `chroma_key` post, multi-res pack):

```bash
npm run generate-ai-fish -- --species bass --from-reference
# → assets/bass-ai/<WxH>/fish.png + fish.json
```

**Optional re-pack** from gitignored raw frames only (no API):

```bash
npm run pack-aseprite -- --sample bass-ai
```

Runtime never loads per-action `*-sheet.png` (removed from assets).

Samples: `bass-ai` · `trout-ai` · `snakehead-ai`  
Resolutions: `32×16` · `48×24` (default) · `64×32` · `96×48`

## Custom player (`AsepritePlayer`)

`src/components/aseprite-player.tsx` — Expo Image + translateX clip on one atlas (no remount / no flash on tag switch).

**Props:** `source`, `sheet`, `tag`, `playing`, `loopMode` (`loop`\|`once`\|`ping-pong`), `speed`, `fpsOverride`, `scale`, `facing`, `awaitNeutral`, `neutralLocalFrame`, `onNeutral`, `onFrame`, `onComplete`

**Imperative handle:** `play(tag?)`, `pause`, `resume`, `seekFrame`, `seekTime`, `getLocalFrame`, `getTag`, `isPlaying`, `isOnNeutral`

## Playground controls

Sample · resolution · facing · stance Idle/Swim · tag chips · Turn action · FPS override / JSON duration · speed · loop mode · scale · seek · pause/restart

## Aquarium

Autonomous cruise/burst/idle/turn using the same tags (cruise→`swim1`, burst→`swim2`, random idle & turn).

## Commands

```bash
cd experiments/pixel-fish-animation
npm install
npm start
npm run typecheck
npm run pack-aseprite
npm run generate-ai-fish -- --species bass --from-reference --only-missing
```

AI generation needs `XAI_API_KEY` + pillow and emits `fish.png`/`fish.json` directly.

## Isolation

Own `package.json` under `experiments/pixel-fish-animation/`. Root `tsconfig.json` **excludes** `experiments/`.
