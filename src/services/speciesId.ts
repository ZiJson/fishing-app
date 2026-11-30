import Constants from "expo-constants";
import { File } from "expo-file-system";

/**
 * xAI Grok vision via Chat Completions.
 * Docs: https://docs.x.ai/developers/model-capabilities/legacy/chat-completions
 * Model (vision-capable): grok-4.7 — https://docs.x.ai/developers/models
 */
export const XAI_VISION_MODEL = "grok-4.7";
export const XAI_CHAT_COMPLETIONS_URL = "https://api.x.ai/v1/chat/completions";

export type SpeciesSuggestion = {
  commonName: string;
  scientificName: string | null;
  confidenceNote: string | null;
  /** Prefill value for the species TextInput. */
  displayName: string;
};

export type SpeciesIdErrorCode =
  | "missing_api_key"
  | "network"
  | "unclear"
  | "api"
  | "parse";

export class SpeciesIdError extends Error {
  readonly code: SpeciesIdErrorCode;

  constructor(code: SpeciesIdErrorCode, message: string) {
    super(message);
    this.name = "SpeciesIdError";
    this.code = code;
  }
}

type ChatCompletionResponse = {
  choices?: {
    message?: {
      content?: string | null;
    };
  }[];
  error?: {
    message?: string;
  };
};

function getXaiApiKey(): string | null {
  const fromExtra = Constants.expoConfig?.extra?.xaiApiKey;
  if (typeof fromExtra === "string" && fromExtra.trim().length > 0) {
    return fromExtra.trim();
  }

  const fromPublic = process.env.EXPO_PUBLIC_XAI_API_KEY;
  if (typeof fromPublic === "string" && fromPublic.trim().length > 0) {
    return fromPublic.trim();
  }

  return null;
}

function mimeTypeFromUri(uri: string): string {
  const bare = uri.split("?")[0] ?? uri;
  const ext = bare.match(/\.([a-zA-Z0-9]+)$/)?.[1]?.toLowerCase();
  switch (ext) {
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    case "jpg":
    case "jpeg":
    default:
      return "image/jpeg";
  }
}

async function photoToDataUrl(photoUri: string): Promise<string> {
  const file = new File(photoUri);
  if (!file.exists) {
    throw new SpeciesIdError("unclear", "找不到照片檔案。");
  }
  const base64 = await file.base64();
  if (!base64) {
    throw new SpeciesIdError("unclear", "無法讀取照片內容。");
  }
  return `data:${mimeTypeFromUri(photoUri)};base64,${base64}`;
}

const SYSTEM_PROMPT = `你是台灣／東亞海域的釣魚魚種辨識助手。使用者會提供一張漁獲照片。
請依台灣、日本、東亞常見釣獲物種優先判斷。
只回傳一個 JSON 物件（不要 markdown、不要其他說明），格式：
{"commonName":"常見中文名","scientificName":"學名或 null","confidenceNote":"一句簡短信心說明","unclear":false}
若照片不是魚、太模糊、或無法辨識，回傳：
{"commonName":null,"scientificName":null,"confidenceNote":"無法辨識的原因","unclear":true}`;

function buildDisplayName(
  commonName: string,
  scientificName: string | null,
): string {
  if (scientificName && scientificName.trim()) {
    return `${commonName.trim()} (${scientificName.trim()})`;
  }
  return commonName.trim();
}

function parseSuggestion(raw: string): SpeciesSuggestion {
  const trimmed = raw.trim();
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new SpeciesIdError("parse", "辨識結果格式無法解析。");
  }

  let parsed: {
    commonName?: string | null;
    scientificName?: string | null;
    confidenceNote?: string | null;
    unclear?: boolean;
  };
  try {
    parsed = JSON.parse(jsonMatch[0]) as typeof parsed;
  } catch {
    throw new SpeciesIdError("parse", "辨識結果格式無法解析。");
  }

  if (parsed.unclear || !parsed.commonName?.trim()) {
    throw new SpeciesIdError(
      "unclear",
      parsed.confidenceNote?.trim() || "照片不夠清楚，無法辨識魚種。",
    );
  }

  const commonName = parsed.commonName.trim();
  const scientificName = parsed.scientificName?.trim() || null;
  const confidenceNote = parsed.confidenceNote?.trim() || null;

  return {
    commonName,
    scientificName,
    confidenceNote,
    displayName: buildDisplayName(commonName, scientificName),
  };
}

/**
 * Call xAI Grok vision (chat/completions) to suggest a fish species from a local photo URI.
 */
export async function identifySpeciesFromPhoto(
  photoUri: string,
  options?: { signal?: AbortSignal },
): Promise<SpeciesSuggestion> {
  const apiKey = getXaiApiKey();
  if (!apiKey) {
    throw new SpeciesIdError(
      "missing_api_key",
      "尚未設定 XAI_API_KEY，請手動輸入魚種。",
    );
  }

  const dataUrl = await photoToDataUrl(photoUri);

  let response: Response;
  try {
    response = await fetch(XAI_CHAT_COMPLETIONS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: XAI_VISION_MODEL,
        temperature: 0.2,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              {
                type: "image_url",
                image_url: {
                  url: dataUrl,
                  detail: "high",
                },
              },
              {
                type: "text",
                text: "請辨識這張漁獲照片中的魚種。",
              },
            ],
          },
        ],
      }),
      signal: options?.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw err;
    }
    throw new SpeciesIdError(
      "network",
      err instanceof Error ? err.message : "網路連線失敗。",
    );
  }

  let payload: ChatCompletionResponse;
  try {
    payload = (await response.json()) as ChatCompletionResponse;
  } catch {
    throw new SpeciesIdError("api", `API 回應無法解析（HTTP ${response.status}）。`);
  }

  if (!response.ok) {
    const message =
      payload.error?.message ?? `辨識服務錯誤（HTTP ${response.status}）。`;
    throw new SpeciesIdError("api", message);
  }

  const content = payload.choices?.[0]?.message?.content;
  if (!content?.trim()) {
    throw new SpeciesIdError("unclear", "模型沒有回傳辨識結果。");
  }

  return parseSuggestion(content);
}

/** User-facing status line for graceful degradation (manual entry still works). */
export function speciesIdStatusMessage(error: unknown): string {
  if (error instanceof SpeciesIdError) {
    switch (error.code) {
      case "missing_api_key":
        return "未設定 API 金鑰，請手動輸入魚種。";
      case "network":
        return "網路失敗，請手動輸入魚種。";
      case "unclear":
        return error.message || "無法辨識，請手動輸入魚種。";
      case "api":
      case "parse":
        return "AI 辨識暫時無法使用，請手動輸入魚種。";
    }
  }
  return "AI 辨識暫時無法使用，請手動輸入魚種。";
}
