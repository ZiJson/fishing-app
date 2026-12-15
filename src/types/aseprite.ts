/** Aseprite JSON (hash) export shape used by product fish atlases. */

export type AsepriteFrameRect = { x: number; y: number; w: number; h: number };

export type AsepriteFrame = {
  frame: AsepriteFrameRect;
  duration: number;
  rotated?: boolean;
  trimmed?: boolean;
  spriteSourceSize?: AsepriteFrameRect;
  sourceSize?: { w: number; h: number };
};

export type AsepriteFrameTag = {
  name: string;
  from: number;
  to: number;
  direction: 'forward' | 'reverse' | 'pingpong';
  data?: string;
};

export type AsepriteMeta = {
  app?: string;
  version?: string;
  image: string;
  format?: string;
  size: { w: number; h: number };
  scale?: string;
  frameTags: AsepriteFrameTag[];
  frameKeys?: string[];
  frameWidth?: number;
  frameHeight?: number;
  frameCount?: number;
  sampleId?: string;
  resolution?: string;
  sliceNotes?: string;
};

export type AsepriteJson = {
  frames: Record<string, AsepriteFrame>;
  meta: AsepriteMeta;
};

export type AsepriteSheet = {
  frames: AsepriteFrame[];
  tags: Record<string, AsepriteFrameTag>;
  tagOrder: string[];
  frameWidth: number;
  frameHeight: number;
  sheetWidth: number;
  sheetHeight: number;
  meta: AsepriteMeta;
};

export type LoopMode = 'loop' | 'once' | 'ping-pong';

export type FishFacing = 'left' | 'right';
