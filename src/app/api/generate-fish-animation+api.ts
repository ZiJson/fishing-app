import {
  generateFishAnimation,
  isGenerateFishAnimationFailure,
  type GenerateFishAnimationFailure,
} from '@/server/generateFishAnimation';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: corsHeaders });
}

function failureStatus(code: GenerateFishAnimationFailure['code']): number {
  switch (code) {
    case 'bad_request':
      return 400;
    case 'unsupported_resolution':
      return 422;
    case 'missing_api_key':
      return 503;
    case 'timeout':
      return 504;
    case 'generate_failed':
    default:
      return 502;
  }
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

/**
 * POST /api/generate-fish-animation
 * Body: { catchId: string, species: string, resolution?: string }
 *
 * On-demand: runs the atlas generator (lab AI or procedural) at FISH_ATLAS_RESOLUTION
 * (default 96x48), writes `.generated/atlases/<catchId>/`, returns PNG+JSON for the
 * client to persist. Aquarium later loads those persisted files — never this POST.
 */
export async function POST(request: Request) {
  let body: { catchId?: unknown; species?: unknown; resolution?: unknown };
  try {
    body = (await request.json()) as {
      catchId?: unknown;
      species?: unknown;
      resolution?: unknown;
    };
  } catch {
    return jsonResponse(
      {
        code: 'bad_request',
        message: '請求本體必須是 JSON。',
      } satisfies GenerateFishAnimationFailure,
      400
    );
  }

  try {
    const result = await generateFishAnimation({
      catchId: typeof body.catchId === 'string' ? body.catchId : '',
      species: typeof body.species === 'string' ? body.species : '',
      resolution: typeof body.resolution === 'string' ? body.resolution : undefined,
    });
    return jsonResponse(result);
  } catch (err) {
    if (isGenerateFishAnimationFailure(err)) {
      return jsonResponse(err, failureStatus(err.code));
    }
    console.error('generate-fish-animation error:', err);
    return jsonResponse(
      {
        code: 'generate_failed',
        message: '伺服器內部錯誤。',
      } satisfies GenerateFishAnimationFailure,
      500
    );
  }
}
