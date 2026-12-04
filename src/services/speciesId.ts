import { File } from 'expo-file-system';
import Constants from 'expo-constants';
import * as ImageManipulator from 'expo-image-manipulator';
import { Platform } from 'react-native';

import type { SpeciesSuggestion } from '@/services/speciesIdTypes';

export type { SpeciesSuggestion };

export type SpeciesIdErrorCode =
  | 'missing_api_key'
  | 'missing_api_token'
  | 'missing_api_url'
  | 'unauthorized'
  | 'network'
  | 'unclear'
  | 'api'
  | 'parse';

export class SpeciesIdError extends Error {
  readonly code: SpeciesIdErrorCode;

  constructor(code: SpeciesIdErrorCode, message: string) {
    super(message);
    this.name = 'SpeciesIdError';
    this.code = code;
  }
}

const IDENTIFY_PATH = '/api/identify-species';
/** Longest edge for the JPEG we send to the server (keeps payload under xAI limits). */
const MAX_EDGE_PX = 1280;
const JPEG_QUALITY = 0.7;

function isLoopbackUrl(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return /localhost|127\.0\.0\.1|::1/i.test(url);
  }
}

/**
 * Host that served this JS bundle (e.g. `172.20.10.3:8081` or tunnel hostname).
 * Prefer this over `localhost` on a physical phone.
 */
function getExpoPackagerHost(): string | null {
  const candidates = [
    Constants.expoConfig?.hostUri,
    Constants.expoGoConfig?.debuggerHost,
    typeof Constants.experienceUrl === 'string' ? Constants.experienceUrl : null,
  ];

  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'string') continue;

    // `exp://172.20.10.3:8081/--/...` or bare `172.20.10.3:8081`
    const withoutScheme = candidate.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
    const host = withoutScheme.split('/')[0]?.trim();
    if (!host || host.includes('localhost') || host.startsWith('127.0.0.1')) {
      continue;
    }
    return host;
  }

  return null;
}

function originFromPackagerHost(host: string): string {
  const isTunnel =
    /\.exp\.direct(?::\d+)?$/i.test(host) ||
    /\.ngrok(?:-free)?\.(?:app|io|dev)(?::\d+)?$/i.test(host) ||
    /tunnel/i.test(host);
  return `${isTunnel ? 'https' : 'http'}://${host}`;
}

/**
 * Base URL for Expo Router API routes.
 * - Explicit non-loopback EXPO_PUBLIC_API_URL wins (production / custom host).
 * - On native, prefer the Expo packager host that already loaded the app
 *   (fixes phone hotspot / LAN when .env still says localhost).
 * - Loopback env is fine for web / simulator.
 * - Empty → relative fetch.
 */
function getApiBaseUrl(): string {
  const fromEnv =
    typeof process.env.EXPO_PUBLIC_API_URL === 'string'
      ? process.env.EXPO_PUBLIC_API_URL.trim().replace(/\/$/, '')
      : '';

  if (fromEnv && !isLoopbackUrl(fromEnv)) {
    return fromEnv;
  }

  if (Platform.OS !== 'web') {
    const packagerHost = getExpoPackagerHost();
    if (packagerHost) {
      return originFromPackagerHost(packagerHost);
    }
  }

  return fromEnv;
}

/**
 * Bearer token the app sends to our `/api/*` routes.
 * Must match server-only `API_AUTH_TOKEN`. Client uses `EXPO_PUBLIC_API_AUTH_TOKEN`
 * so Metro can embed it for local/dev; treat it as a shared app secret, not a user login.
 */
function getApiAuthToken(): string | null {
  const fromEnv = process.env.EXPO_PUBLIC_API_AUTH_TOKEN;
  if (typeof fromEnv === 'string' && fromEnv.trim().length > 0) {
    return fromEnv.trim();
  }
  return null;
}

/**
 * Resize + re-encode to JPEG so we never send HEIC / huge camera files /
 * mislabeled mime types that trigger xAI `invalid_image` 400s.
 */
async function photoToDataUrl(photoUri: string): Promise<string> {
  try {
    const result = await ImageManipulator.manipulateAsync(
      photoUri,
      [{ resize: { width: MAX_EDGE_PX } }],
      {
        compress: JPEG_QUALITY,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      }
    );

    if (result.base64?.trim()) {
      return `data:image/jpeg;base64,${result.base64.replace(/\s+/g, '')}`;
    }
  } catch {
    // Fall through to raw file read.
  }

  const file = new File(photoUri);
  if (!file.exists) {
    throw new SpeciesIdError('unclear', '找不到照片檔案。');
  }
  const base64 = (await file.base64())?.replace(/\s+/g, '');
  if (!base64) {
    throw new SpeciesIdError('unclear', '無法讀取照片內容。');
  }
  // Last resort: assume JPEG. HEIC without manipulator may still 400 upstream.
  return `data:image/jpeg;base64,${base64}`;
}

type ApiErrorBody = {
  code?: string;
  message?: string;
  upstreamStatus?: number;
  upstreamCode?: string;
  upstreamError?: string;
};

function mapServerError(status: number, body: ApiErrorBody): SpeciesIdError {
  const message =
    body.message?.trim() || body.upstreamError?.trim() || `辨識服務錯誤（HTTP ${status}）。`;

  if (status === 401 || status === 403 || body.code === 'unauthorized') {
    return new SpeciesIdError('unauthorized', message);
  }

  switch (body.code) {
    case 'missing_api_key':
      return new SpeciesIdError('missing_api_key', message);
    case 'unclear':
      return new SpeciesIdError('unclear', message);
    case 'parse':
      return new SpeciesIdError('parse', message);
    case 'bad_request':
      return new SpeciesIdError('api', message);
    case 'api':
    default:
      return new SpeciesIdError('api', message);
  }
}

/**
 * Identify species by posting the photo to our Expo Router API route.
 * The server holds `XAI_API_KEY`; the client never talks to api.x.ai directly.
 */
export async function identifySpeciesFromPhoto(
  photoUri: string,
  options?: { signal?: AbortSignal }
): Promise<SpeciesSuggestion> {
  const dataUrl = await photoToDataUrl(photoUri);
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${IDENTIFY_PATH}`;
  const authToken = getApiAuthToken();
  if (!authToken) {
    throw new SpeciesIdError(
      'missing_api_token',
      '未設定 EXPO_PUBLIC_API_AUTH_TOKEN（須與伺服器 API_AUTH_TOKEN 相同）。'
    );
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ imageDataUrl: dataUrl }),
      signal: options?.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    throw new SpeciesIdError(
      'network',
      err instanceof Error
        ? err.message
        : '無法連線辨識伺服器。請確認 Expo 已啟動，實體裝置需設定 EXPO_PUBLIC_API_URL。'
    );
  }

  let payload: SpeciesSuggestion | ApiErrorBody;
  try {
    payload = (await response.json()) as SpeciesSuggestion | ApiErrorBody;
  } catch {
    throw new SpeciesIdError('api', `辨識回應無法解析（HTTP ${response.status}）。`);
  }

  if (!response.ok) {
    throw mapServerError(response.status, payload as ApiErrorBody);
  }

  const suggestion = payload as SpeciesSuggestion;
  if (!suggestion.displayName?.trim() && !suggestion.commonName?.trim()) {
    throw new SpeciesIdError('parse', '辨識結果格式無法解析。');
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
      case 'missing_api_key':
        return '伺服器未設定 API 金鑰，請手動輸入魚種。';
      case 'missing_api_token':
        return '未設定 API 授權權杖，請手動輸入魚種。';
      case 'unauthorized':
        return 'API 授權失敗，請檢查 API_AUTH_TOKEN，請手動輸入魚種。';
      case 'missing_api_url':
        return '未設定 API 網址，請手動輸入魚種。';
      case 'network':
        return '無法連線辨識伺服器，請手動輸入魚種。';
      case 'unclear':
        return error.message || '無法辨識，請手動輸入魚種。';
      case 'api':
        if (error.message && !error.message.startsWith('辨識服務錯誤')) {
          return `${error.message}（可改手動輸入魚種）`;
        }
        return 'AI 辨識暫時無法使用，請手動輸入魚種。';
      case 'parse':
        return 'AI 辨識暫時無法使用，請手動輸入魚種。';
    }
  }
  return 'AI 辨識暫時無法使用，請手動輸入魚種。';
}
