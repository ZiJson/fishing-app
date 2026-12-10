import type { FishAtlasResolutionId } from '@/config/fish-atlas';
import { getApiAuthToken, getApiBaseUrl, type ApiErrorBody } from '@/lib/api';
import type { AsepriteJson } from '@/types/aseprite';

const GENERATE_PATH = '/api/generate-fish-animation';

export type FishAnimationResult = {
  catchId: string;
  species: string;
  sampleId: string;
  resolution: FishAtlasResolutionId;
  frameWidth: number;
  frameHeight: number;
  status: 'ready';
  cached: false;
  generator: 'lab' | 'procedural';
  matchedAliases: string[];
  pngBase64: string;
  sheetJson: AsepriteJson;
  serverAtlasDir: string;
};

export type FishAnimationErrorCode =
  | 'missing_api_token'
  | 'unauthorized'
  | 'network'
  | 'bad_request'
  | 'unsupported_resolution'
  | 'missing_api_key'
  | 'generate_failed'
  | 'timeout'
  | 'api'
  | 'parse';

export class FishAnimationError extends Error {
  readonly code: FishAnimationErrorCode;

  constructor(code: FishAnimationErrorCode, message: string) {
    super(message);
    this.name = 'FishAnimationError';
    this.code = code;
  }
}

function mapServerError(status: number, body: ApiErrorBody): FishAnimationError {
  const message = body.message?.trim() || `動畫服務錯誤（HTTP ${status}）。`;

  if (status === 401 || status === 403 || body.code === 'unauthorized') {
    return new FishAnimationError('unauthorized', message);
  }

  switch (body.code) {
    case 'bad_request':
      return new FishAnimationError('bad_request', message);
    case 'unsupported_resolution':
      return new FishAnimationError('unsupported_resolution', message);
    case 'missing_api_key':
      return new FishAnimationError('missing_api_key', message);
    case 'timeout':
      return new FishAnimationError('timeout', message);
    case 'generate_failed':
      return new FishAnimationError('generate_failed', message);
    default:
      return new FishAnimationError('api', message);
  }
}

/**
 * Ask the backend to generate an Aseprite atlas on demand for this catch's species.
 * Caller must persist pngBase64 + sheetJson to FileSystem before aquarium playback.
 */
export async function generateFishAnimationForCatch(
  input: { catchId: string; species: string },
  options?: { signal?: AbortSignal }
): Promise<FishAnimationResult> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${GENERATE_PATH}`;
  const authToken = getApiAuthToken();
  if (!authToken) {
    throw new FishAnimationError(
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
      body: JSON.stringify({
        catchId: input.catchId,
        species: input.species,
      }),
      signal: options?.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    throw new FishAnimationError(
      'network',
      err instanceof Error
        ? err.message
        : '無法連線動畫伺服器。請確認 Expo 已啟動，實體裝置需設定 EXPO_PUBLIC_API_URL。'
    );
  }

  let payload: FishAnimationResult | ApiErrorBody;
  try {
    payload = (await response.json()) as FishAnimationResult | ApiErrorBody;
  } catch {
    throw new FishAnimationError('api', `動畫回應無法解析（HTTP ${response.status}）。`);
  }

  if (!response.ok) {
    throw mapServerError(response.status, payload as ApiErrorBody);
  }

  const result = payload as FishAnimationResult;
  if (!result.sampleId || !result.resolution || !result.pngBase64 || !result.sheetJson) {
    throw new FishAnimationError('parse', '動畫結果格式無法解析。');
  }

  return result;
}

export function fishAnimationStatusMessage(error: unknown): string {
  if (error instanceof FishAnimationError) {
    switch (error.code) {
      case 'missing_api_token':
        return '未設定 API 授權權杖，無法加入魚缸。';
      case 'unauthorized':
        return 'API 授權失敗，請檢查 API_AUTH_TOKEN。';
      case 'network':
        return '無法連線動畫伺服器，請稍後再試。';
      case 'missing_api_key':
        return error.message;
      case 'timeout':
        return '產生魚動畫逾時，請稍後再試。';
      case 'generate_failed':
      case 'unsupported_resolution':
      case 'bad_request':
        return error.message;
      case 'api':
      case 'parse':
        return error.message || '無法產生魚動畫，請稍後再試。';
    }
  }
  return '無法產生魚動畫，請稍後再試。';
}
