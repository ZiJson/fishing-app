import { promises as fs } from 'node:fs';
import path from 'node:path';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

/**
 * GET /api/fish-atlas?catchId=…
 * Optional server-side load of an already-generated atlas (from 「加入魚缸」).
 * Prefer client FileSystem URIs for aquarium playback; this is a fallback/debug path.
 */
export function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const catchId = url.searchParams.get('catchId')?.trim() ?? '';
  const file = url.searchParams.get('file')?.trim() ?? 'json';

  if (!catchId || catchId.includes('/') || catchId.includes('..')) {
    return Response.json(
      { code: 'bad_request', message: 'catchId 必填且不可含路徑。' },
      { status: 400, headers: corsHeaders }
    );
  }

  const dir = path.join(process.cwd(), '.generated', 'atlases', catchId);
  if (file === 'png') {
    try {
      const buf = await fs.readFile(path.join(dir, 'fish.png'));
      return new Response(buf, {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'image/png',
          'Cache-Control': 'private, max-age=3600',
        },
      });
    } catch {
      return Response.json(
        { code: 'not_found', message: '尚無此漁獲的已產生 atlas PNG。' },
        { status: 404, headers: corsHeaders }
      );
    }
  }

  try {
    const text = await fs.readFile(path.join(dir, 'fish.json'), 'utf8');
    return new Response(text, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch {
    return Response.json(
      { code: 'not_found', message: '尚無此漁獲的已產生 atlas JSON。' },
      { status: 404, headers: corsHeaders }
    );
  }
}
