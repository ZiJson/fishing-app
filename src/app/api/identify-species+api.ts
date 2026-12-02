import {
  identifySpeciesWithGrok,
  isIdentifySpeciesFailure,
  type IdentifySpeciesFailure,
} from "@/server/identifySpeciesWithGrok";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: corsHeaders });
}

function failureStatus(code: IdentifySpeciesFailure["code"]): number {
  switch (code) {
    case "bad_request":
      return 400;
    case "missing_api_key":
      return 503;
    case "unclear":
      return 422;
    case "parse":
    case "api":
    default:
      return 502;
  }
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

/**
 * POST /api/identify-species
 * Body: { imageDataUrl: "data:image/...;base64,..." }
 * Server-only XAI_API_KEY — never exposed to the client.
 */
export async function POST(request: Request) {
  let body: { imageDataUrl?: unknown };
  try {
    body = (await request.json()) as { imageDataUrl?: unknown };
  } catch {
    return jsonResponse(
      {
        code: "bad_request",
        message: "請求本體必須是 JSON。",
      } satisfies IdentifySpeciesFailure,
      400,
    );
  }

  const imageDataUrl =
    typeof body.imageDataUrl === "string" ? body.imageDataUrl : "";

  try {
    const suggestion = await identifySpeciesWithGrok(imageDataUrl);
    return jsonResponse(suggestion);
  } catch (err) {
    if (isIdentifySpeciesFailure(err)) {
      return jsonResponse(err, failureStatus(err.code));
    }
    console.error("identify-species error:", err);
    return jsonResponse(
      {
        code: "api",
        message: "伺服器內部錯誤。",
      } satisfies IdentifySpeciesFailure,
      500,
    );
  }
}
