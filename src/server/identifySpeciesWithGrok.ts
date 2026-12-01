/**
 * Server-only Grok vision species ID.
 * Docs: https://docs.x.ai/developers/model-capabilities/legacy/chat-completions
 * Model: grok-4.7 — https://docs.x.ai/developers/models
 *
 * xAI image limits (chat/completions): JPEG/PNG/(WebP/ICO per docs); ≥512 total
 * pixels; max ~20–25 MiB. Errors often look like:
 * `{ "code": "invalid_image", "error": "…" }`  (error is a STRING, not {message}).
 */

import type {
  IdentifySpeciesFailure,
  SpeciesSuggestion,
} from "@/services/speciesIdTypes";

export type { IdentifySpeciesFailure, SpeciesSuggestion };

export const XAI_VISION_MODEL = "grok-4.7";
export const XAI_CHAT_COMPLETIONS_URL = "https://api.x.ai/v1/chat/completions";

/** Soft cap for decoded image bytes we will forward (well under xAI’s ~20 MiB). */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
/** Reject tiny/test payloads that fail xAI’s ≥512 total-pixel rule. */
export const MIN_IMAGE_BYTES = 2 * 1024;

type ChatCompletionResponse = {
  choices?: {
    message?: {
      content?: string | null;
    };
  }[];
  code?: string | number;
  error?: string | { message?: string; code?: string; type?: string };
  message?: string;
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

const DATA_URL_RE =
  /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/;

function normalizeDataUrl(value: string): {
  mime: string;
  base64: string;
  dataUrl: string;
} {
  const match = value.trim().match(DATA_URL_RE);
  if (!match) {
    const error: IdentifySpeciesFailure = {
      code: "bad_request",
      message: "請提供有效的 imageDataUrl（data:image/...;base64,...）。",
    };
    throw error;
  }

  const mime = match[1].toLowerCase();
  // Strip whitespace/newlines PowerShell or copy-paste often inserts into base64.
  const base64 = match[2].replace(/\s+/g, "");

  if (!base64 || base64.length % 4 !== 0) {
    const error: IdentifySpeciesFailure = {
      code: "bad_request",
      message:
        "imageDataUrl 的 base64 無法解碼（可能被截斷或含無效字元）。請改送完整 JPEG。",
    };
    throw error;
  }

  const allowed = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
  ]);
  if (!allowed.has(mime)) {
    const error: IdentifySpeciesFailure = {
      code: "bad_request",
      message: `不支援的圖片格式 ${mime}。請使用 JPEG 或 PNG（iPhone 請先轉成 JPEG）。`,
    };
    throw error;
  }

  // Approximate decoded size: 3/4 of base64 length.
  const approxBytes = Math.floor((base64.length * 3) / 4);
  if (approxBytes < MIN_IMAGE_BYTES) {
    const error: IdentifySpeciesFailure = {
      code: "bad_request",
      message: `圖片太小（約 ${approxBytes} bytes）。xAI 要求影像總像素 ≥ 512；請送真實漁獲照片。`,
    };
    throw error;
  }
  if (approxBytes > MAX_IMAGE_BYTES) {
    const error: IdentifySpeciesFailure = {
      code: "bad_request",
      message: `圖片太大（約 ${Math.round(approxBytes / (1024 * 1024))} MiB）。請壓成 ≤ ${MAX_IMAGE_BYTES / (1024 * 1024)} MiB 的 JPEG 再試。`,
    };
    throw error;
  }

  const normalizedMime = mime === "image/jpg" ? "image/jpeg" : mime;
  return {
    mime: normalizedMime,
    base64,
    dataUrl: `data:${normalizedMime};base64,${base64}`,
  };
}

/** xAI uses `{ code, error }` where `error` is often a plain string. */
export function extractXaiError(
  payload: ChatCompletionResponse,
  status: number,
): Pick<
  IdentifySpeciesFailure,
  "message" | "upstreamStatus" | "upstreamCode" | "upstreamError"
> {
  const upstreamCode =
    payload.code !== undefined && payload.code !== null
      ? String(payload.code)
      : typeof payload.error === "object" && payload.error?.code
        ? String(payload.error.code)
        : undefined;

  let upstreamError: string | undefined;
  if (typeof payload.error === "string" && payload.error.trim()) {
    upstreamError = payload.error.trim();
  } else if (
    typeof payload.error === "object" &&
    payload.error?.message?.trim()
  ) {
    upstreamError = payload.error.message.trim();
  } else if (typeof payload.message === "string" && payload.message.trim()) {
    upstreamError = payload.message.trim();
  }

  if (!upstreamError) {
    try {
      const raw = JSON.stringify(payload);
      if (raw && raw !== "{}") {
        upstreamError = raw.slice(0, 500);
      }
    } catch {
      // ignore
    }
  }

  const parts = [
    `xAI HTTP ${status}`,
    upstreamCode ? `code=${upstreamCode}` : null,
    upstreamError ?? "（無錯誤訊息）",
  ].filter(Boolean);

  return {
    message: parts.join(": "),
    upstreamStatus: status,
    upstreamCode,
    upstreamError,
  };
}

/**
 * Call xAI Grok vision with a data URL. Uses server-only `XAI_API_KEY`.
 */
export async function identifySpeciesWithGrok(
  imageDataUrl: string,
): Promise<SpeciesSuggestion> {
  if (!imageDataUrl?.trim()) {
    const error: IdentifySpeciesFailure = {
      code: "bad_request",
      message: "請提供有效的 imageDataUrl（data:image/...;base64,...）。",
    };
    throw error;
  }

  const { dataUrl } = normalizeDataUrl(imageDataUrl);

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
                  url: dataUrl,
                  // After client resize, auto is enough and cheaper than high.
                  detail: "auto",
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
  const rawText = await response.text();
  try {
    payload = JSON.parse(rawText) as ChatCompletionResponse;
  } catch {
    const error: IdentifySpeciesFailure = {
      code: "api",
      message: `API 回應無法解析（HTTP ${response.status}）：${rawText.slice(0, 300)}`,
      upstreamStatus: response.status,
      upstreamError: rawText.slice(0, 500),
    };
    throw error;
  }

  if (!response.ok) {
    const extracted = extractXaiError(payload, response.status);
    const error: IdentifySpeciesFailure = {
      code: "api",
      ...extracted,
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
