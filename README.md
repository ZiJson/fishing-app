# 釣魚人 (fishing-app)

可互動、可分享的釣魚日誌（Expo + React Native）。MVP：拍照入帳 → AI 魚種建議 → 本機儲存 → 圖鑑列表。

## Tabs

- **魚缸** — placeholder（虛擬魚缸後續再做）
- **圖鑑** — 讀取 SQLite 中的漁獲列表／詳情
- **紀錄** — 相機或相簿 → Grok 視覺辨識建議魚種 → 確認 → `expo-file-system` + `expo-sqlite`

## AI fish species ID (xAI Grok)

On the **確認漁獲** screen, the app calls xAI’s Chat Completions API with the catch photo and prefills the species field. You can edit before saving. Missing key, network errors, or unclear photos fall back to manual entry.

| Item | Value |
| --- | --- |
| Endpoint | `POST https://api.x.ai/v1/chat/completions` |
| Model | `grok-4.7` (vision-capable) |
| Docs | [Chat Completions](https://docs.x.ai/developers/model-capabilities/legacy/chat-completions), [Models](https://docs.x.ai/developers/models) |
| Service module | `src/services/speciesId.ts` |

### Set the API key (local / Expo Go)

1. Copy `.env.example` → `.env`
2. Set `XAI_API_KEY=` to your key from [console.x.ai](https://console.x.ai/)
3. Restart Expo (`npx expo start`) so `app.config.js` picks up the env

`app.config.js` reads `process.env.XAI_API_KEY` (or `EXPO_PUBLIC_XAI_API_KEY`) into `expo.extra.xaiApiKey`, which the app reads via `expo-constants`. This avoids requiring an `EXPO_PUBLIC_` prefix for Expo Go local dev.

**Security:** a client-side key is **MVP-only**. For production, proxy requests through your own backend so the key never ships in the app bundle.

## Run (Expo Go / simulator)

```sh
cp .env.example .env   # then set XAI_API_KEY
npm install
npx expo start
```

Then open in **Expo Go** on a device, or press `i` / `a` for iOS / Android simulators.

### Catch → AI species → encyclopedia

1. Put `XAI_API_KEY` in `.env` and restart Expo.
2. Open the **紀錄** tab.
3. Tap **開啟相機** (physical device) or **從相簿選擇** (simulator-friendly).
4. On **確認漁獲**, wait for **AI 辨識中…** — the species field should prefill (common name + scientific name when available). Edit if needed.
5. Tap **儲存到圖鑑** — photo is copied into the app documents folder and a row is inserted in SQLite.
6. You land on the detail screen; **圖鑑** shows the same record in the list.

Without a key (or on network failure), the species field stays empty and a short hint asks you to type the name manually.

## Stack notes

- Data: `src/data/` (`db.ts`, `catches.ts`, `catch-photos.ts`)
- Species ID: `src/services/speciesId.ts` (Grok vision; no aquarium swimming / 3D in this step)
