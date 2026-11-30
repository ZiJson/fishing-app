# 釣魚人 (fishing-app)

可互動、可分享的釣魚日誌（Expo + React Native）。MVP step 1：拍照入帳 → 本機儲存 → 圖鑑列表。

## Tabs

- **魚缸** — placeholder（虛擬魚缸後續再做）
- **圖鑑** — 讀取 SQLite 中的漁獲列表／詳情
- **紀錄** — 相機或相簿 → 確認 → `expo-file-system` + `expo-sqlite`

## Run (Expo Go / simulator)

```sh
npm install
npx expo start
```

Then open in **Expo Go** on a device, or press `i` / `a` for iOS / Android simulators.

### Catch → encyclopedia path

1. Open the **紀錄** tab.
2. Tap **開啟相機** (physical device) or **從相簿選擇** (simulator-friendly).
3. Grant camera / photo library permission if prompted.
4. On **確認漁獲**, enter a species name (required) and optional notes.
5. Tap **儲存到圖鑑** — photo is copied into the app documents folder and a row is inserted in SQLite.
6. You land on the detail screen; **圖鑑** shows the same record in the list.

## Stack notes

- Data: `src/data/` (`db.ts`, `catches.ts`, `catch-photos.ts`)
- No AI identification and no aquarium swimming in this step.
