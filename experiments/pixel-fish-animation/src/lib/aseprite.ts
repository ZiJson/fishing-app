import type {
  AsepriteFrame,
  AsepriteFrameTag,
  AsepriteJson,
  AsepriteSheet,
} from '@/types/aseprite';

/**
 * Parse Aseprite hash JSON into an ordered sheet.
 * Prefer meta.frameKeys when present; else sort by (y,x) of frame rect.
 */
export function parseAsepriteJson(json: AsepriteJson): AsepriteSheet {
  const { frames: map, meta } = json;
  let ordered: AsepriteFrame[];
  if (meta.frameKeys && meta.frameKeys.length > 0) {
    ordered = meta.frameKeys.map((k) => {
      const f = map[k];
      if (!f) throw new Error(`Missing frame key ${k}`);
      return f;
    });
  } else {
    ordered = Object.values(map).sort((a, b) => a.frame.y - b.frame.y || a.frame.x - b.frame.x);
  }

  const tags: Record<string, AsepriteFrameTag> = {};
  const tagOrder: string[] = [];
  for (const t of meta.frameTags ?? []) {
    tags[t.name] = t;
    tagOrder.push(t.name);
  }

  const fw = meta.frameWidth ?? ordered[0]?.frame.w ?? 0;
  const fh = meta.frameHeight ?? ordered[0]?.frame.h ?? 0;

  return {
    frames: ordered,
    tags,
    tagOrder,
    frameWidth: fw,
    frameHeight: fh,
    sheetWidth: meta.size.w,
    sheetHeight: meta.size.h,
    meta,
  };
}

export function tagFrameCount(sheet: AsepriteSheet, tagName: string): number {
  const t = sheet.tags[tagName];
  if (!t) return 0;
  return t.to - t.from + 1;
}

export function absoluteFrameIndex(
  sheet: AsepriteSheet,
  tagName: string,
  localFrame: number
): number {
  const t = sheet.tags[tagName];
  if (!t) return 0;
  const count = t.to - t.from + 1;
  const local = Math.max(0, Math.min(localFrame, count - 1));
  return t.from + local;
}

export function frameDurationMs(
  sheet: AsepriteSheet,
  absIndex: number,
  opts?: { fpsOverride?: number | null; speed?: number }
): number {
  const speed = opts?.speed != null && opts.speed > 0 ? opts.speed : 1;
  if (opts?.fpsOverride != null && opts.fpsOverride > 0) {
    return 1000 / opts.fpsOverride / speed;
  }
  const d = sheet.frames[absIndex]?.duration ?? 100;
  return Math.max(1, d / speed);
}
