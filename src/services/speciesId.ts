import { File } from "expo-file-system";

import type { SpeciesSuggestion } from "@/services/speciesIdTypes";

export type { SpeciesSuggestion };

export type SpeciesIdErrorCode =
  | "missing_api_key"
  | "missing_api_url"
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

const IDENTIFY_PATH = "/api/identify-species";

/**
 * Base URL for Expo Router API routes.
 * - Empty / unset: relative fetch (works with `npx expo start` via Expo Router origin).
 * - Set EXPO_PUBLIC_API_URL for physical devices that cannot reach localhost
 *   (e.g. http://192.168.1.10:8081).
 */
function getApiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (typeof fromEnv === "string" && fromEnv.trim().length > 0) {
    return fromEnv.trim().replace(/\/$/, "");
  }
  return "";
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

type ApiErrorBody = {
  code?: string;
  message?: string;
};

function mapServerError(
  status: number,
  body: ApiErrorBody,
): SpeciesIdError {
  const message = body.message?.trim() || `辨識服務錯誤（HTTP ${status}）。`;
  switch (body.code) {
    case "missing_api_key":
      return new SpeciesIdError("missing_api_key", message);
    case "unclear":
      return new SpeciesIdError("unclear", message);
    case "parse":
      return new SpeciesIdError("parse", message);
    case "bad_request":
      return new SpeciesIdError("api", message);
    case "api":
    default:
      return new SpeciesIdError("api", message);
  }
}

/**
 * Identify species by posting the photo to our Expo Router API route.
 * The server holds `XAI_API_KEY`; the client never talks to api.x.ai directly.
 */
export async function identifySpeciesFromPhoto(
  photoUri: string,
  options?: { signal?: AbortSignal },
): Promise<SpeciesSuggestion> {
  const dataUrl = await photoToDataUrl(photoUri);
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${IDENTIFY_PATH}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ imageDataUrl: dataUrl }),
      signal: options?.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw err;
    }
    throw new SpeciesIdError(
      "network",
      err instanceof Error
        ? err.message
        : "無法連線辨識伺服器。請確認 Expo 已啟動，實體裝置需設定 EXPO_PUBLIC_API_URL。",
    );
  }

  let payload: SpeciesSuggestion | ApiErrorBody;
  try {
    payload = (await response.json()) as SpeciesSuggestion | ApiErrorBody;
  } catch {
    throw new SpeciesIdError(
      "api",
      `辨識回應無法解析（HTTP ${response.status}）。`,
    );
  }

  if (!response.ok) {
    throw mapServerError(response.status, payload as ApiErrorBody);
  }

  const suggestion = payload as SpeciesSuggestion;
  if (!suggestion.displayName?.trim() && !suggestion.commonName?.trim()) {
    throw new SpeciesIdError("parse", "辨識結果格式無法解析。");
  }

  if (!suggestion.displayName?.trim() && suggestion.commonName?.trim()) {
    return {
      ...suggestion,
      displayName: suggestion.scientificName
        ? `${suggestion.commonName} (${suggestion.scientificName})`
        : suggestion.commonName,
    };
  }

  return suggestion;
}

/** User-facing status line for graceful degradation (manual entry still works). */
export function speciesIdStatusMessage(error: unknown): string {
  if (error instanceof SpeciesIdError) {
    switch (error.code) {
      case "missing_api_key":
        return "伺服器未設定 API 金鑰，請手動輸入魚種。";
      case "missing_api_url":
        return "未設定 API 網址，請手動輸入魚種。";
      case "network":
        return "無法連線辨識伺服器，請手動輸入魚種。";
      case "unclear":
        return error.message || "無法辨識，請手動輸入魚種。";
      case "api":
      case "parse":
        return "AI 辨識暫時無法使用，請手動輸入魚種。";
    }
  }
  return "AI 辨識暫時無法使用，請手動輸入魚種。";
}
