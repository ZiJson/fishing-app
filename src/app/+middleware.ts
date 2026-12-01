import type { MiddlewareFunction } from "expo-router/server";

/**
 * Protect all Expo Router API routes with a shared Bearer token.
 * Matcher: `/api/[...path]` covers `/api/ping`, `/api/identify-species`, etc.
 * SDK 58+: middleware is stable when `web.output` is `"server"` (see app.json).
 * No `unstable_useServerMiddleware` flag needed.
 */
export const unstable_settings = {
  matcher: {
    patterns: ["/api/[...path]"],
  },
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function jsonAuthError(status: 401 | 403, message: string): Response {
  return Response.json(
    { code: "unauthorized", message },
    {
      status,
      headers: {
        ...corsHeaders,
        ...(status === 401
          ? { "WWW-Authenticate": 'Bearer realm="api"' }
          : {}),
      },
    },
  );
}

/** Length-aware compare so wrong tokens don't short-circuit on first char. */
function tokensEqual(expected: string, provided: string): boolean {
  if (expected.length !== provided.length) {
    return false;
  }
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) {
    mismatch |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return mismatch === 0;
}

const middleware: MiddlewareFunction = (request) => {
  // CORS preflight never sends Authorization — let API route OPTIONS handlers respond.
  if (request.method === "OPTIONS") {
    return;
  }

  const expected = process.env.API_AUTH_TOKEN?.trim();
  if (!expected) {
    console.error(
      "[api middleware] API_AUTH_TOKEN is not set; rejecting all /api requests.",
    );
    return jsonAuthError(401, "伺服器未設定 API 授權權杖。");
  }

  const header = request.headers.get("authorization");
  if (!header) {
    return jsonAuthError(401, "缺少 Authorization Bearer 權杖。");
  }

  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match?.[1]) {
    return jsonAuthError(401, "Authorization 必須為 Bearer 權杖。");
  }

  const provided = match[1].trim();
  if (!provided || !tokensEqual(expected, provided)) {
    return jsonAuthError(403, "Authorization Bearer 權杖無效。");
  }

  // Valid token — continue to the API route handler.
};

export default middleware;
