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
| `idle1` | 0–3 | mouth closed |
| `idle2` | 4–9 | mouth open-close |
| `idle3` | 10–13 | fin flick, closed |
| `swim1` | 14–19 | cruise S-curve |
| `swim2` | 20–25 | deep / aggressive wag |
| `turn1` | 26–30 | standard SE→front→SW |
| `turn2` | 31–35 | banked / tight roll |

Local frame **0** of every tag = shared neutral rest (handoffs).

Pack from legacy per-action sheets (or after AI regen):

```bash
npm run pack-aseprite
# or: python3 scripts/pack-aseprite-atlas.py [--sample bass-ai] [--res 48x24]
```

Samples: `bass-ai` · `trout-ai` · `shark-ai`  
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

AI generation still needs `XAI_API_KEY` + pillow; then re-run `pack-aseprite`.

## Isolation

Own `package.json` under `experiments/pixel-fish-animation/`. Root `tsconfig.json` **excludes** `experiments/`.
