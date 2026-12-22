import { Font, Glyph, Path } from 'opentype.js';

export type SvFamilyId =
  | 'superveloz-basic-one'
  | 'superveloz-basic-2'
  | 'superveloz-basic-3'
  | 'superveloz-rasgos'
  | 'superveloz-complements';

export interface SvModuleDef {
  id: string;
  f: SvFamilyId;
  w: number;
  h: number;
  d: string;
}

export interface PlacedModule {
  uid: string;
  moduleId: string;
  /** Center X in SVG artboard coordinates (0..1000, left sidebearing at LSB_X) */
  x: number;
  /** Center Y in SVG artboard coordinates (0 = ascender +800, 800 = baseline 0, 1000 = descender -200) */
  y: number;
  /** Scale multiplier relative to base MODULE_SCALE */
  scale: number;
  /** Rotation in degrees (e.g. 0, 90, 180, 270 or arbitrary) */
  rotation: number;
  flipX: boolean;
  flipY: boolean;
}

export interface GlyphDesign {
  /** Advance width in UPM (distance from LSB_X to right sidebearing) */
  advanceWidth: number;
  pieces: PlacedModule[];
}

export const UPM = 1000;
export const ASCENDER = 800;
export const CAP_HEIGHT = 700;
export const X_HEIGHT = 490;
export const DESCENDER = -200;

/** SVG artboard Y coordinates corresponding to typographic metrics */
export const Y_ASCENDER = 0; // +800 UPM
export const Y_CAP = ASCENDER - CAP_HEIGHT; // 100 (+700 UPM)
export const Y_XHEIGHT = ASCENDER - X_HEIGHT; // 310 (+490 UPM)
export const Y_BASELINE = ASCENDER; // 800 (0 UPM)
export const Y_DESCENDER = ASCENDER - DESCENDER; // 1000 (-200 UPM)

/** Left origin (x=0 in font space) inside the 1000-wide artboard */
export const LSB_X = 160;
export const DEFAULT_ADVANCE = 560;

/**
 * Base scale mapping raw Super-Veloz module units (standard height ~90)
 * so that a 90-unit stem equals half or full cap height cleanly.
 * 700 / 90 ≈ 7.78 puts full-height stems directly from baseline to cap height!
 */
export const MODULE_BASE_SCALE = 700 / 90.5;

export const SV_FAMILIES: { id: SvFamilyId; label: string; labelRu: string; labelEn: string }[] = [
  { id: 'superveloz-basic-one', label: 'Basic I', labelRu: 'Основные I', labelEn: 'Basic I' },
  { id: 'superveloz-basic-2', label: 'Basic II', labelRu: 'Основные II', labelEn: 'Basic II' },
  { id: 'superveloz-basic-3', label: 'Light', labelRu: 'Тонкие', labelEn: 'Light' },
  { id: 'superveloz-rasgos', label: 'Swashes', labelRu: 'Росчерки', labelEn: 'Swashes' },
  { id: 'superveloz-complements', label: 'Ornaments', labelRu: 'Декор', labelEn: 'Ornaments' },
];

export const LATIN_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const CYRILLIC_CHARS = 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'.split('');
export const DIGIT_CHARS = '0123456789'.split('');

/** Compute the SVG transform string for a placed module in artboard coordinates (0..1000) */
export function getPieceSvgTransform(piece: PlacedModule, mod: SvModuleDef): string {
  const s = MODULE_BASE_SCALE * piece.scale;
  const sx = piece.flipX ? -s : s;
  const sy = piece.flipY ? -s : s;
  return `translate(${piece.x.toFixed(1)}, ${piece.y.toFixed(1)}) rotate(${piece.rotation}) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) translate(${(-mod.w / 2).toFixed(2)}, ${(-mod.h / 2).toFixed(2)})`;
}

/** Transform a local module point (mx, my) into artboard SVG coordinates (ax, ay) */
function transformPointToArtboard(
  mx: number,
  my: number,
  piece: PlacedModule,
  mod: SvModuleDef,
): [number, number] {
  const s = MODULE_BASE_SCALE * piece.scale;
  let px = (mx - mod.w / 2) * (piece.flipX ? -s : s);
  let py = (my - mod.h / 2) * (piece.flipY ? -s : s);
  if (piece.rotation !== 0) {
    const rad = (piece.rotation * Math.PI) / 180;
    const c = Math.cos(rad);
    const sn = Math.sin(rad);
    const rx = px * c - py * sn;
    const ry = px * sn + py * c;
    px = rx;
    py = ry;
  }
  return [piece.x + px, piece.y + py];
}

/** Compute the axis-aligned bounding box of a placed module in artboard coordinates */
export function getPieceBounds(
  piece: PlacedModule,
  mod: SvModuleDef,
): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number } {
  const corners: [number, number][] = [
    transformPointToArtboard(0, 0, piece, mod),
    transformPointToArtboard(mod.w, 0, piece, mod),
    transformPointToArtboard(mod.w, mod.h, piece, mod),
    transformPointToArtboard(0, mod.h, piece, mod),
  ];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [cx, cy] of corners) {
    if (cx < minX) minX = cx;
    if (cy < minY) minY = cy;
    if (cx > maxX) maxX = cx;
    if (cy > maxY) maxY = cy;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

/**
 * Parse an SVG path `d` string containing M, L, C, Z commands
 * and emit transformed coordinates directly into an opentype.Path (Y-up font space).
 */
function appendSvgPathToOpentype(
  otPath: Path,
  d: string,
  piece: PlacedModule,
  mod: SvModuleDef,
): void {
  const tokens = d.match(/[MLCZmlcz]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g);
  if (!tokens) return;

  const toFont = (mx: number, my: number): [number, number] => {
    const [ax, ay] = transformPointToArtboard(mx, my, piece, mod);
    // Font X = artboardX - LSB_X; Font Y = ASCENDER - artboardY (Y-up!)
    return [Math.round(ax - LSB_X), Math.round(ASCENDER - ay)];
  };

  let i = 0;
  let cmd = '';
  while (i < tokens.length) {
    const tok = tokens[i];
    if (/^[MLCZmlcz]$/.test(tok)) {
      cmd = tok;
      i += 1;
      if (cmd === 'Z' || cmd === 'z') {
        otPath.close();
        continue;
      }
    }
    if (cmd === 'M') {
      const x = Number(tokens[i]);
      const y = Number(tokens[i + 1]);
      i += 2;
      const [fx, fy] = toFont(x, y);
      otPath.moveTo(fx, fy);
      cmd = 'L';
    } else if (cmd === 'L') {
      const x = Number(tokens[i]);
      const y = Number(tokens[i + 1]);
      i += 2;
      const [fx, fy] = toFont(x, y);
      otPath.lineTo(fx, fy);
    } else if (cmd === 'C') {
      const x1 = Number(tokens[i]);
      const y1 = Number(tokens[i + 1]);
      const x2 = Number(tokens[i + 2]);
      const y2 = Number(tokens[i + 3]);
      const x = Number(tokens[i + 4]);
      const y = Number(tokens[i + 5]);
      i += 6;
      const [fx1, fy1] = toFont(x1, y1);
      const [fx2, fy2] = toFont(x2, y2);
      const [fx, fy] = toFont(x, y);
      otPath.curveTo(fx1, fy1, fx2, fy2, fx, fy);
    } else {
      i += 1;
    }
  }
}

/**
 * Compile all assembled glyphs into a real, installable OpenType (.otf) font ArrayBuffer.
 */
export function buildSuperVelozOtf(
  glyphsMap: Record<string, GlyphDesign>,
  moduleIndex: Map<string, SvModuleDef>,
  familyName = 'Super-Veloz Custom',
): ArrayBuffer {
  const notdefPath = new Path();
  notdefPath.moveTo(80, 0);
  notdefPath.lineTo(80, 700);
  notdefPath.lineTo(440, 700);
  notdefPath.lineTo(440, 0);
  notdefPath.close();
  notdefPath.moveTo(130, 50);
  notdefPath.lineTo(390, 50);
  notdefPath.lineTo(390, 650);
  notdefPath.lineTo(130, 650);
  notdefPath.close();

  const otGlyphs: Glyph[] = [
    new Glyph({
      name: '.notdef',
      unicode: 0,
      advanceWidth: 520,
      path: notdefPath,
    }),
    new Glyph({
      name: 'space',
      unicode: 32,
      advanceWidth: 320,
      path: new Path(),
    }),
  ];

  const addedUnicodes = new Set<number>([0, 32]);

  for (const [char, design] of Object.entries(glyphsMap)) {
    if (!design || design.pieces.length === 0) continue;
    const unicode = char.codePointAt(0);
    if (!unicode || addedUnicodes.has(unicode)) continue;

    const path = new Path();
    for (const piece of design.pieces) {
      const mod = moduleIndex.get(piece.moduleId);
      if (!mod) continue;
      appendSvgPathToOpentype(path, mod.d, piece, mod);
    }

    const advanceWidth = Math.max(180, Math.round(design.advanceWidth));
    otGlyphs.push(
      new Glyph({
        name: `uni${unicode.toString(16).toUpperCase().padStart(4, '0')}`,
        unicode,
        advanceWidth,
        path,
      }),
    );
    addedUnicodes.add(unicode);

    // Also mirror uppercase -> lowercase if lowercase isn't separately designed
    const lower = char.toLowerCase();
    if (lower !== char && (!glyphsMap[lower] || glyphsMap[lower].pieces.length === 0)) {
      const lowerCode = lower.codePointAt(0);
      if (lowerCode && !addedUnicodes.has(lowerCode)) {
        otGlyphs.push(
          new Glyph({
            name: `uni${lowerCode.toString(16).toUpperCase().padStart(4, '0')}`,
            unicode: lowerCode,
            advanceWidth,
            path,
          }),
        );
        addedUnicodes.add(lowerCode);
      }
    }
  }

  const font = new Font({
    familyName,
    styleName: 'Regular',
    unitsPerEm: UPM,
    ascender: ASCENDER,
    descender: DESCENDER,
    glyphs: otGlyphs,
  });

  return font.toArrayBuffer();
}

/**
 * Starter modular glyphs for S, U, P, E, R, V, L, O, Z built from authentic Super-Veloz modules
 * so the live typetester displays "SUPER VELOZ" immediately and every letter is editable.
 */
export function createStarterGlyphs(): Record<string, GlyphDesign> {
  let seq = 1;
  const p = (
    moduleId: string,
    x: number,
    y: number,
    opts?: Partial<Pick<PlacedModule, 'scale' | 'rotation' | 'flipX' | 'flipY'>>,
  ): PlacedModule => ({
    uid: `init-${seq++}`,
    moduleId,
    x,
    y,
    scale: opts?.scale ?? 1,
    rotation: opts?.rotation ?? 0,
    flipX: opts?.flipX ?? false,
    flipY: opts?.flipY ?? false,
  });

  // Reference: Y_CAP = 100, Y_BASELINE = 800, midY = 450, LSB_X = 160
  // Authentic bold modules from superveloz-basic-one:
  //   001: bold vertical bar (w=44.9, h=90.5)
  //   002: bold diagonal bar (w=53.1, h=90.5)
  //   004: bold half-moon curve (w=52.1, h=90.9)
  //   005/006: bold J/U rounded stems (w=52.0, h=90.8)
  //   007: bold S-curve (w=53.6, h=90.2)
  //   009: bold diagonal stroke (w=60.6, h=90.5)
  //   029: crisp thin bar (w=5.1, h=89.5)
  return {
    S: {
      advanceWidth: 500,
      pieces: [
        p('superveloz-basic-one_007', 410, 450, { scale: 1.0 }),
      ],
    },
    U: {
      advanceWidth: 540,
      pieces: [
        p('superveloz-basic-one_005', 325, 450, { scale: 0.96 }),
        p('superveloz-basic-one_006', 535, 450, { scale: 0.96 }),
      ],
    },
    P: {
      advanceWidth: 500,
      pieces: [
        p('superveloz-basic-one_001', 285, 450, { scale: 0.98 }),
        p('superveloz-basic-one_004', 475, 290, { scale: 0.56, flipX: true }),
      ],
    },
    E: {
      advanceWidth: 480,
      pieces: [
        p('superveloz-basic-one_001', 285, 450, { scale: 0.98 }),
        p('superveloz-basic-one_001', 460, 185, { scale: 0.42, rotation: 90 }),
        p('superveloz-basic-one_001', 435, 450, { scale: 0.36, rotation: 90 }),
        p('superveloz-basic-one_001', 460, 715, { scale: 0.42, rotation: 90 }),
      ],
    },
    R: {
      advanceWidth: 520,
      pieces: [
        p('superveloz-basic-one_001', 285, 450, { scale: 0.98 }),
        p('superveloz-basic-one_004', 475, 290, { scale: 0.56, flipX: true }),
        p('superveloz-basic-one_009', 495, 625, { scale: 0.48, flipX: true }),
      ],
    },
    V: {
      advanceWidth: 540,
      pieces: [
        p('superveloz-basic-one_002', 330, 450, { scale: 0.98 }),
        p('superveloz-basic-one_002', 525, 450, { scale: 0.98, flipX: true }),
      ],
    },
    L: {
      advanceWidth: 460,
      pieces: [
        p('superveloz-basic-one_001', 285, 450, { scale: 0.98 }),
        p('superveloz-basic-one_001', 450, 715, { scale: 0.44, rotation: 90 }),
      ],
    },
    O: {
      advanceWidth: 560,
      pieces: [
        p('superveloz-basic-one_004', 320, 450, { scale: 0.98 }),
        p('superveloz-basic-one_004', 560, 450, { scale: 0.98, flipX: true }),
      ],
    },
    Z: {
      advanceWidth: 520,
      pieces: [
        p('superveloz-basic-one_001', 415, 185, { scale: 0.52, rotation: 90 }),
        p('superveloz-basic-one_009', 415, 450, { scale: 0.88 }),
        p('superveloz-basic-one_001', 415, 715, { scale: 0.52, rotation: 90 }),
      ],
    },
  };
}
