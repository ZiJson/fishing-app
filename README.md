# 釣魚人 (fishing-app)

可互動、可分享的釣魚日誌（Expo + React Native）。MVP：拍照入帳 → AI 魚種建議 → 本機儲存 → 圖鑑列表。

## Tabs

- **魚缸** — 像素魚 Aseprite atlas 游動（從圖鑑「加入魚缸」）
- **圖鑑** — 讀取 SQLite 中的漁獲列表／詳情；詳情可「加入魚缸」
- **紀錄** — 相機或相簿 → 伺服器端 Grok 視覺辨識建議魚種 → 確認 → `expo-file-system` + `expo-sqlite`

## AI fish species ID (xAI Grok via Expo Router)

The catch review screen uploads the photo to **our** API route. The server calls xAI; the app never holds `XAI_API_KEY`.

| Item      | Value                                                                                                                                                         |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App route | `POST /api/identify-species` (`src/app/api/identify-species+api.ts`)                                                                                          |
| Upstream  | `POST https://api.x.ai/v1/chat/completions`                                                                                                                   |
| Model     | `grok-4.7` (vision-capable)                                                                                                                                   |
| Docs      | [API Routes](https://docs.expo.dev/router/reference/api-routes/), [Chat Completions](https://docs.x.ai/developers/model-capabilities/legacy/chat-completions) |
| Client    | `src/services/speciesId.ts`                                                                                                                                   |
| Server    | `src/server/identifySpeciesWithGrok.ts`                                                                                                                       |

Request body: `{ "imageDataUrl": "data:image/jpeg;base64,..." }`  
Success JSON: `{ commonName, scientificName, confidenceNote, displayName }`

The client resizes/re-encodes to JPEG (max edge 1280, quality 0.7) before upload. The server strips whitespace from base64, rejects tiny/huge payloads, and **passes through xAI’s real error** (`{ code, error }` where `error` is a string — not OpenAI’s `{ error: { message } }`). Upstream fields: `upstreamStatus`, `upstreamCode`, `upstreamError`.

Missing key, network errors, or unclear photos fall back to manual species entry.

### Env vars

| Variable                     | Where                                          | Purpose                                                                                                            |
| ---------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `XAI_API_KEY`                | **Server only** (`.env`, never `EXPO_PUBLIC_`) | Auth to xAI from the API route                                                                                     |
| `API_AUTH_TOKEN`             | **Server only** (`.env`, never `EXPO_PUBLIC_`) | Bearer secret checked by `src/app/+middleware.ts` for all `/api/*`                                                 |
| `EXPO_PUBLIC_API_AUTH_TOKEN` | Client                                         | Must match `API_AUTH_TOKEN`; sent as `Authorization: Bearer …`                                                     |
| `EXPO_PUBLIC_API_URL`        | Client                                         | Absolute base URL for native/device (e.g. `http://192.168.1.10:8081`). Optional on web / when relative fetch works |
| `FISH_ATLAS_RESOLUTION`      | Server                                         | On-demand atlas generation size (default `96x48`). Single size only                                              |
| `EXPO_PUBLIC_FISH_ATLAS_RESOLUTION` | Client                                  | Client scale defaults (default `96x48`)                                                                          |
| `FISH_ATLAS_GENERATOR`       | Server                                         | `lab` (default, xAI + Node lab script) or `procedural` (fast synthetic atlas)                                    |

```sh
cp .env.example .env
# set XAI_API_KEY=...
# set API_AUTH_TOKEN and EXPO_PUBLIC_API_AUTH_TOKEN to the same value
# for a phone on Wi-Fi, set EXPO_PUBLIC_API_URL=http://<PC-LAN-IP>:8081
```

### API middleware (Bearer)

Expo Router **server middleware** (`src/app/+middleware.ts`) runs before `/api/*` handlers (SDK 58 stable; `web.output: "server"` already set). It requires `Authorization: Bearer <API_AUTH_TOKEN>`. Missing/malformed → **401**; wrong token → **403**. `OPTIONS` is allowed through for CORS.

### Run locally (PC + Expo Go)

1. Put secrets in `.env` (see above).
2. Start the Expo **dev server** (serves the app **and** API routes — project already has `web.output: "server"`):

```sh
npm install
npx expo start
```

API routes are available at `http://localhost:8081/api/...` while Metro is running.

3. Open in **Expo Go** (same LAN). If the device cannot reach `localhost`, set `EXPO_PUBLIC_API_URL` to your PC’s LAN IP and reload the app.
4. Smoke-test auth from the PC (PowerShell). Use the same value as `API_AUTH_TOKEN` in `.env`:

```powershell
# Expect 401 without Authorization
Invoke-RestMethod -Method GET http://localhost:8081/api/ping

# Expect 200 { pong: true } with Bearer
$headers = @{ Authorization = "Bearer $env:API_AUTH_TOKEN" }
Invoke-RestMethod -Method GET http://localhost:8081/api/ping -Headers $headers

# identify-species (structured error without a real fish photo is OK)
$body = @{ imageDataUrl = "data:image/jpeg;base64,AAAA" } | ConvertTo-Json
Invoke-RestMethod -Method POST http://localhost:8081/api/identify-species -Headers ($headers + @{ "Content-Type" = "application/json" }) -Body $body
```

curl equivalents:

```sh
curl -s -o /dev/null -w "%{http_code}" http://localhost:8081/api/ping
# 401

curl -s http://localhost:8081/api/ping -H "Authorization: Bearer $API_AUTH_TOKEN"
# {"pong":true}

curl -s -X POST http://localhost:8081/api/identify-species \
  -H "Authorization: Bearer $API_AUTH_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"imageDataUrl":"data:image/jpeg;base64,AAAA"}'
```

### Production note (EAS Hosting)

Deploy the web/server bundle later with `npx expo export -p web` and `npx eas-cli@latest deploy` ([EAS Hosting](https://docs.expo.dev/eas/hosting/introduction/)). Store `XAI_API_KEY` and `API_AUTH_TOKEN` as hosting/server secrets (`eas env:create`), not only in the client. Point native builds at the deployed origin via the Expo Router `origin` plugin (or `EXPO_UNSTABLE_DEPLOY_SERVER=1` for automatic linking).

To serve an **exported** production bundle locally for testing: `npx expo export -p web` then `npx expo serve`.

## Catch → AI species → encyclopedia → aquarium

1. Set `XAI_API_KEY`, matching `API_AUTH_TOKEN` / `EXPO_PUBLIC_API_AUTH_TOKEN`, and `EXPO_PUBLIC_API_URL` if on a physical device.
2. Optional: `FISH_ATLAS_RESOLUTION=96x48` (default) — product aquarium generates **one** atlas size only.
3. `npx expo start` → Expo Go.
4. **紀錄** → camera or library → **確認漁獲**.
5. Wait for **AI 辨識中…** — species prefills; edit if needed.
6. **儲存到圖鑑** → detail / **圖鑑** list.
7. Open a catch detail → **加入魚缸** → `POST /api/generate-fish-animation` → fish swims on **魚缸** tab (Aseprite atlas + custom player).

### Fish animation API (on-demand)

| Item | Value |
| --- | --- |
| Generate | `POST /api/generate-fish-animation` — **only** from 圖鑑 **加入魚缸** |
| Body | `{ "catchId": string, "species": string }` |
| Success | `{ …, pngBase64, sheetJson, generator, cached: false }` |
| Persist | Client writes `document/aquarium-atlases/<catchId>/fish.{png,json}` + SQLite URIs |
| Aquarium load | Reads those file URIs via `loadResidentAtlas` — **no** generate call |
| Optional GET | `GET /api/fish-atlas?catchId=…&file=json\|png` (server `.generated/atlases/<catchId>/`) |
| Config | `FISH_ATLAS_RESOLUTION` (default `96x48`), `FISH_ATLAS_GENERATOR` (`lab` \| `procedural`) |
| Entrypoint | `node scripts/generate-fish-atlas-on-demand.mjs` (lab → `scripts/generate-ai-fish-sheets.mjs`) |

## Stack notes

- Data: `src/data/` (`db.ts`, `catches.ts`, `aquarium.ts`, `aquarium-atlases.ts`, `catch-photos.ts`)
- Species ID: client `src/services/speciesId.ts` → server `POST /api/identify-species` → Grok
- Aquarium: `src/components/aquarium/*` + `src/hooks/use-swimming-fish.ts` (Aseprite player from pixel-fish lab)
- On-demand generator (Node, **no Python**): `scripts/generate-fish-atlas-on-demand.mjs` + `sharp`
