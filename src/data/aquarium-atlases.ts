import { Directory, File, Paths } from 'expo-file-system';

import type { AsepriteJson } from '@/types/aseprite';

const AQUARIUM_DIR_NAME = 'aquarium-atlases';

function getAquariumAtlasRoot(): Directory {
  return new Directory(Paths.document, AQUARIUM_DIR_NAME);
}

export function ensureAquariumAtlasRoot(): Directory {
  const dir = getAquariumAtlasRoot();
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function catchAtlasDir(catchId: string): Directory {
  const root = ensureAquariumAtlasRoot();
  return new Directory(root, catchId);
}

/**
 * Persist an on-demand generated atlas into the app document directory.
 * Aquarium loads these file URIs later — never re-calls generate.
 */
export async function persistGeneratedAtlas(
  catchId: string,
  input: { pngBase64: string; sheetJson: AsepriteJson }
): Promise<{ atlasPngUri: string; atlasJsonUri: string }> {
  const dir = catchAtlasDir(catchId);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }

  const pngFile = new File(dir, 'fish.png');
  const jsonFile = new File(dir, 'fish.json');

  if (pngFile.exists) pngFile.delete();
  if (jsonFile.exists) jsonFile.delete();

  await pngFile.write(input.pngBase64, { encoding: 'base64' });
  await jsonFile.write(JSON.stringify(input.sheetJson));

  return {
    atlasPngUri: pngFile.uri,
    atlasJsonUri: jsonFile.uri,
  };
}

/** Load a previously persisted atlas JSON for aquarium playback. */
export async function readPersistedAtlasJson(atlasJsonUri: string): Promise<AsepriteJson> {
  const file = new File(atlasJsonUri);
  if (!file.exists) {
    throw new Error('找不到已儲存的 fish.json');
  }
  const text = await file.text();
  return JSON.parse(text) as AsepriteJson;
}

export function deletePersistedAtlas(catchId: string): void {
  try {
    const dir = catchAtlasDir(catchId);
    if (dir.exists) {
      dir.delete();
    }
  } catch {
    // Best-effort cleanup.
  }
}
