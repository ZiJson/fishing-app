/**
 * Server-only Grok vision species ID.
 * Docs: https://docs.x.ai/developers/model-capabilities/legacy/chat-completions
 * Model: grok-4.7 — https://docs.x.ai/developers/models
 */

import type {
  IdentifySpeciesFailure,
  SpeciesSuggestion,
} from "@/services/speciesIdTypes";

export type { IdentifySpeciesFailure, SpeciesSuggestion };

export const XAI_VISION_MODEL = "grok-4.7";
export const XAI_CHAT_COMPLETIONS_URL = "https://api.x.ai/v1/chat/completions";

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
    const error: IdentifySpeciesFailure = {
      code: "parse",
      message: "辨識結果格式無法解析。",
    };
    throw error;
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
    const error: IdentifySpeciesFailure = {
      code: "parse",
      message: "辨識結果格式無法解析。",
    };
    throw error;
  }

  if (parsed.unclear || !parsed.commonName?.trim()) {
    const error: IdentifySpeciesFailure = {
      code: "unclear",
      message:
        parsed.confidenceNote?.trim() || "照片不夠清楚，無法辨識魚種。",
    };
    throw error;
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

function isDataUrl(value: string): boolean {
  return /^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(value);
}

/**
 * Call xAI Grok vision with a data URL. Uses server-only `XAI_API_KEY`.
 */
export async function identifySpeciesWithGrok(
  imageDataUrl: string,
): Promise<SpeciesSuggestion> {
  if (!imageDataUrl || !isDataUrl(imageDataUrl)) {
    const error: IdentifySpeciesFailure = {
      code: "bad_request",
      message: "請提供有效的 imageDataUrl（data:image/...;base64,...）。",
    };
    throw error;
  }

  const apiKey = process.env.XAI_API_KEY?.trim();
  if (!apiKey) {
    const error: IdentifySpeciesFailure = {
      code: "missing_api_key",
      message: "伺服器尚未設定 XAI_API_KEY。",
    };
    throw error;
  }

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
                  url: imageDataUrl,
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
    });
  } catch (err) {
    const error: IdentifySpeciesFailure = {
      code: "api",
      message: err instanceof Error ? err.message : "無法連線 xAI。",
    };
    throw error;
  }

  let payload: ChatCompletionResponse;
  try {
    payload = (await response.json()) as ChatCompletionResponse;
  } catch {
    const error: IdentifySpeciesFailure = {
      code: "api",
      message: `API 回應無法解析（HTTP ${response.status}）。`,
    };
    throw error;
  }

  if (!response.ok) {
    const error: IdentifySpeciesFailure = {
      code: "api",
      message:
        payload.error?.message ?? `辨識服務錯誤（HTTP ${response.status}）。`,
    };
    throw error;
  }

  const content = payload.choices?.[0]?.message?.content;
  if (!content?.trim()) {
    const error: IdentifySpeciesFailure = {
      code: "unclear",
      message: "模型沒有回傳辨識結果。",
    };
    throw error;
  }

  return parseSuggestion(content);
}

export function isIdentifySpeciesFailure(
  value: unknown,
): value is IdentifySpeciesFailure {
  return (
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    "message" in value &&
    typeof (value as IdentifySpeciesFailure).code === "string" &&
    typeof (value as IdentifySpeciesFailure).message === "string"
  );
}
