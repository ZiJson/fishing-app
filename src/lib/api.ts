import Constants from 'expo-constants';
import { Platform } from 'react-native';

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
 * - On native, prefer the Expo packager host that already loaded the app.
 * - Loopback env is fine for web / simulator.
 * - Empty → relative fetch.
 */
export function getApiBaseUrl(): string {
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
 * Must match server-only `API_AUTH_TOKEN`.
 */
export function getApiAuthToken(): string | null {
  const fromEnv = process.env.EXPO_PUBLIC_API_AUTH_TOKEN;
  if (typeof fromEnv === 'string' && fromEnv.trim().length > 0) {
    return fromEnv.trim();
  }
  return null;
}

export type ApiErrorBody = {
  code?: string;
  message?: string;
  upstreamStatus?: number;
  upstreamCode?: string;
  upstreamError?: string;
};
