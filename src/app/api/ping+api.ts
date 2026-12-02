const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: corsHeaders });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

/**
 * GET /api/ping
 * Smoke-test that Expo Router API routes are reachable.
 */
export function GET() {
  return jsonResponse({ pong: true });
}

/**
 * POST /api/ping
 * Optional echo of the request JSON body (or raw text).
 */
export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    try {
      const body = await request.json();
      return jsonResponse({ pong: true, echo: body });
    } catch {
      return jsonResponse(
        { pong: false, error: "Request body must be valid JSON." },
        400,
      );
    }
  }

  const text = await request.text();
  return jsonResponse({
    pong: true,
    echo: text.length > 0 ? text : null,
  });
}
