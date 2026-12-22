import { parse, type Font } from 'opentype.js';
import type { Lang } from '../i18n/LanguageContext';

export type HistoryGroupId = 'skeletons' | 'serifs' | 'textures' | 'baroque';
export type HistoryExportFormat = 'svg' | 'png' | 'html';

export interface HistoryGroupDef {
  id: HistoryGroupId;
  label: string;
  labelEn?: string;
}

export interface HistoryLayerDef {
  id: string; // '01'..'21'
  label: string;
  labelEn?: string;
  cssFamily: string;
  group: HistoryGroupId;
  needsGhost?: boolean;
}

export interface HistoryLayerInstance {
  layerId: string;
  color: string; // 'auto' or hex color
}

export interface HistoryCharItem {
  uid: string;
  char: string;
  layers: HistoryLayerInstance[];
}

export interface HistorySwatch {
  value: string;
  label: string;
  labelEn?: string;
  hex?: string;
}

export interface HistoryExportOptions {
  fontSize: number;
  trackingEm: number;
  isDark: boolean;
  includeBackground: boolean;
}

export const HISTORY_GROUPS: HistoryGroupDef[] = [
  { id: 'skeletons', label: 'Скелеты', labelEn: 'Skeletons' },
  { id: 'serifs', label: 'Засечки', labelEn: 'Serifs' },
  { id: 'textures', label: 'Текстуры', labelEn: 'Textures' },
  { id: 'baroque', label: 'Барокко', labelEn: 'Baroque' },
];

export const HISTORY_LAYERS: HistoryLayerDef[] = [
  // Skeletons (01–07)
  { id: '01', label: 'Тонкий', labelEn: 'Thin', cssFamily: 'Title-History01', group: 'skeletons' },
  { id: '02', label: 'Антиква', labelEn: 'Roman', cssFamily: 'Title-History02', group: 'skeletons' },
  { id: '03', label: 'Трафарет', labelEn: 'Stencil', cssFamily: 'Title-History03', group: 'skeletons' },
  { id: '04', label: 'Гротеск', labelEn: 'Sans', cssFamily: 'Title-History04', group: 'skeletons' },
  { id: '05', label: 'Скруглённый', labelEn: 'Rounded', cssFamily: 'Title-History05', group: 'skeletons' },
  { id: '06', label: 'Точки', labelEn: 'Dots', cssFamily: 'Title-History06', group: 'skeletons' },
  { id: '07', label: 'Пиксель', labelEn: 'Pixel', cssFamily: 'Title-History07', group: 'skeletons' },

  // Serifs (08–11)
  { id: '08', label: 'Антиквенные', labelEn: 'Bracketed', cssFamily: 'Title-History08', group: 'serifs', needsGhost: true },
  { id: '09', label: 'Клиновидные', labelEn: 'Wedge', cssFamily: 'Title-History09', group: 'serifs', needsGhost: true },
  { id: '10', label: 'Волосяные', labelEn: 'Hairline', cssFamily: 'Title-History10', group: 'serifs', needsGhost: true },
  { id: '11', label: 'Брусковые', labelEn: 'Slab', cssFamily: 'Title-History11', group: 'serifs', needsGhost: true },

  // Textures & effects (12–16)
  { id: '12', label: 'Орнамент', labelEn: 'Ornament', cssFamily: 'Title-History12', group: 'textures' },
  { id: '13', label: 'Тень', labelEn: 'Shadow', cssFamily: 'Title-History13', group: 'textures' },
  { id: '14', label: 'Инлайн', labelEn: 'Inline', cssFamily: 'Title-History14', group: 'textures' },
  { id: '15', label: 'Полосы', labelEn: 'Stripes', cssFamily: 'Title-History15', group: 'textures' },
  { id: '16', label: 'Контур', labelEn: 'Outline', cssFamily: 'Title-History16', group: 'textures' },

  // Baroque & swashes (17–21)
  { id: '17', label: 'Росчерки', labelEn: 'Swashes', cssFamily: 'Title-History17', group: 'baroque', needsGhost: true },
  { id: '18', label: 'Барокко контур', labelEn: 'Baroque Outline', cssFamily: 'Title-History18', group: 'baroque' },
  { id: '19', label: 'Барокко заливка', labelEn: 'Baroque Fill', cssFamily: 'Title-History19', group: 'baroque' },
  { id: '20', label: 'Барокко точки', labelEn: 'Baroque Dots', cssFamily: 'Title-History20', group: 'baroque' },
  { id: '21', label: 'Барокко штрих', labelEn: 'Baroque Hatch', cssFamily: 'Title-History21', group: 'baroque' },
];

export const HISTORY_LAYER_MAP: Map<string, HistoryLayerDef> = new Map(
  HISTORY_LAYERS.map((layer) => [layer.id, layer]),
);

export const HISTORY_SWATCHES: HistorySwatch[] = [
  { value: 'auto', label: 'Авто', labelEn: 'Auto' },
  { value: '#111111', label: 'Чёрный', labelEn: 'Black', hex: '#111111' },
  { value: '#ffffff', label: 'Белый', labelEn: 'White', hex: '#ffffff' },
  { value: '#767676', label: 'Серый', labelEn: 'Gray', hex: '#767676' },
  { value: '#d9483b', label: 'Киноварь', labelEn: 'Vermilion', hex: '#d9483b' },
  { value: '#e14b6a', label: 'Кармин', labelEn: 'Carmine', hex: '#e14b6a' },
  { value: '#2b59c3', label: 'Кобальт', labelEn: 'Cobalt', hex: '#2b59c3' },
  { value: '#1f7a5c', label: 'Изумруд', labelEn: 'Emerald', hex: '#1f7a5c' },
  { value: '#c88a1e', label: 'Охра', labelEn: 'Ochre', hex: '#c88a1e' },
  { value: '#6e44b5', label: 'Индиго', labelEn: 'Indigo', hex: '#6e44b5' },
];

export function getHistoryGroupLabel(group: HistoryGroupDef, lang: Lang): string {
  return lang === 'en' && group.labelEn ? group.labelEn : group.label;
}

export function getHistoryLayerLabel(layer: HistoryLayerDef, lang: Lang): string {
  return lang === 'en' && layer.labelEn ? layer.labelEn : layer.label;
}

export function getHistorySwatchLabel(swatch: HistorySwatch, lang: Lang): string {
  return lang === 'en' && swatch.labelEn ? swatch.labelEn : swatch.label;
}

const ACCENT_HEXES = ['#d9483b', '#e14b6a', '#2b59c3', '#1f7a5c', '#c88a1e', '#6e44b5'];

let uidCounter = 1;
export function nextHistoryUid(): string {
  uidCounter += 1;
  return `hc-${uidCounter}`;
}

export function resolveLayerColor(color: string, isDark: boolean): string {
  if (!color || color === 'auto') {
    return isDark ? '#ffffff' : '#111111';
  }
  return color;
}

export function isSupportedHistoryChar(ch: string): boolean {
  if (ch.length !== 1) return false;
  const code = ch.charCodeAt(0);
  return code >= 32 && code <= 126;
}

export function cloneLayers(layers: HistoryLayerInstance[]): HistoryLayerInstance[] {
  return layers.map((l) => ({ layerId: l.layerId, color: l.color }));
}

export function cloneItems(items: HistoryCharItem[]): HistoryCharItem[] {
  return items.map((item) => ({
    uid: item.uid,
    char: item.char,
    layers: cloneLayers(item.layers),
  }));
}

export const DEFAULT_FALLBACK_LAYERS: HistoryLayerInstance[] = [
  { layerId: '04', color: 'auto' },
];

export function createStarterHistoryItems(): HistoryCharItem[] {
  const starter: Array<{ char: string; layers: HistoryLayerInstance[] }> = [
    {
      char: 'H',
      layers: [
        { layerId: '04', color: 'auto' },
        { layerId: '08', color: 'auto' },
        { layerId: '13', color: '#d9483b' },
      ],
    },
    {
      char: 'I',
      layers: [
        { layerId: '02', color: 'auto' },
        { layerId: '10', color: 'auto' },
        { layerId: '17', color: '#2b59c3' },
      ],
    },
    {
      char: 'S',
      layers: [
        { layerId: '14', color: 'auto' },
        { layerId: '09', color: '#d9483b' },
      ],
    },
    {
      char: 'T',
      layers: [
        { layerId: '05', color: 'auto' },
        { layerId: '16', color: '#c88a1e' },
      ],
    },
    {
      char: 'O',
      layers: [
        { layerId: '12', color: 'auto' },
        { layerId: '01', color: 'auto' },
      ],
    },
    {
      char: 'R',
      layers: [
        { layerId: '15', color: 'auto' },
        { layerId: '11', color: '#2b59c3' },
      ],
    },
    {
      char: 'Y',
      layers: [
        { layerId: '18', color: 'auto' },
        { layerId: '20', color: '#d9483b' },
      ],
    },
  ];

  return starter.map((entry) => ({
    uid: nextHistoryUid(),
    char: entry.char,
    layers: cloneLayers(entry.layers),
  }));
}

/**
 * Syncs an edited string to HistoryCharItem[] while preserving per-character
 * layer stacks and colors across unchanged prefix and suffix spans.
 */
export function syncTextToItems(
  prevItems: HistoryCharItem[],
  nextText: string,
  fallbackLayers: HistoryLayerInstance[] = DEFAULT_FALLBACK_LAYERS,
): HistoryCharItem[] {
  const prevLen = prevItems.length;
  const nextLen = nextText.length;

  let prefixLen = 0;
  while (
    prefixLen < prevLen &&
    prefixLen < nextLen &&
    prevItems[prefixLen].char === nextText[prefixLen]
  ) {
    prefixLen += 1;
  }

  let suffixLen = 0;
  while (
    suffixLen < prevLen - prefixLen &&
    suffixLen < nextLen - prefixLen &&
    prevItems[prevLen - 1 - suffixLen].char === nextText[nextLen - 1 - suffixLen]
  ) {
    suffixLen += 1;
  }

  const findTemplateLayers = (insertIndex: number): HistoryLayerInstance[] => {
    for (let i = Math.min(insertIndex - 1, prevLen - 1); i >= 0; i -= 1) {
      if (prevItems[i].char !== ' ' && prevItems[i].layers.length > 0) {
        return cloneLayers(prevItems[i].layers);
      }
    }
    for (let i = insertIndex; i < prevLen; i += 1) {
      if (prevItems[i].char !== ' ' && prevItems[i].layers.length > 0) {
        return cloneLayers(prevItems[i].layers);
      }
    }
    return cloneLayers(fallbackLayers);
  };

  const prefix = prevItems.slice(0, prefixLen);
  const middleCount = nextLen - prefixLen - suffixLen;
  const template = middleCount > 0 ? findTemplateLayers(prefixLen) : [];
  const middle: HistoryCharItem[] = [];

  for (let i = 0; i < middleCount; i += 1) {
    const ch = nextText[prefixLen + i];
    middle.push({
      uid: nextHistoryUid(),
      char: ch,
      layers: ch === ' ' ? [] : cloneLayers(template),
    });
  }

  const suffix = suffixLen > 0 ? prevItems.slice(prevLen - suffixLen) : [];
  return [...prefix, ...middle, ...suffix];
}

interface RandomBaseRecipe {
  base: string;
  serifs: string[];
  accents: string[];
}

const RANDOM_RECIPES: RandomBaseRecipe[] = [
  { base: '01', serifs: ['08', '09', '10'], accents: ['13', '06', '17'] },
  { base: '02', serifs: ['08', '09', '10', '11'], accents: ['13', '16', '17'] },
  { base: '03', serifs: ['08', '09', '10', '11'], accents: ['01', '06', '13'] },
  { base: '04', serifs: ['08', '09', '11'], accents: ['13', '17'] },
  { base: '05', serifs: ['11'], accents: ['13', '16'] },
  { base: '06', serifs: ['08', '10'], accents: ['01', '13', '17'] },
  { base: '07', serifs: ['10', '11'], accents: ['13'] },
  { base: '12', serifs: ['08', '09', '11'], accents: ['13', '01'] },
  { base: '14', serifs: ['08', '09', '10'], accents: ['13', '17'] },
  { base: '15', serifs: ['08', '09', '11'], accents: ['13'] },
  { base: '16', serifs: ['08', '10'], accents: ['13', '04'] },
  { base: '18', serifs: [], accents: ['20', '21'] },
  { base: '19', serifs: [], accents: ['20'] },
  { base: '21', serifs: [], accents: ['18', '20'] },
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateRandomLayerStack(useAccentColor = true): HistoryLayerInstance[] {
  const recipe = pick(RANDOM_RECIPES);
  const stack: HistoryLayerInstance[] = [{ layerId: recipe.base, color: 'auto' }];
  const used = new Set<string>([recipe.base]);

  // Index 0 (leftmost pill) is topmost: accents/serifs go in front, shadow '13' goes behind
  if (recipe.serifs.length > 0 && Math.random() < 0.8) {
    const serif = pick(recipe.serifs);
    if (!used.has(serif)) {
      used.add(serif);
      stack.unshift({
        layerId: serif,
        color: useAccentColor && Math.random() < 0.35 ? pick(ACCENT_HEXES) : 'auto',
      });
    }
  }

  if (recipe.accents.length > 0 && Math.random() < 0.72) {
    const accent = pick(recipe.accents);
    if (!used.has(accent)) {
      used.add(accent);
      const color = useAccentColor ? pick(ACCENT_HEXES) : 'auto';
      if (accent === '13') {
        stack.push({ layerId: accent, color });
      } else {
        stack.unshift({ layerId: accent, color });
      }
    }
  }

  if (stack.length === 1 && recipe.accents.length > 0) {
    const fallbackAccent = recipe.accents[0];
    if (fallbackAccent === '13') {
      stack.push({
        layerId: fallbackAccent,
        color: useAccentColor ? pick(ACCENT_HEXES) : 'auto',
      });
    } else {
      stack.unshift({
        layerId: fallbackAccent,
        color: useAccentColor ? pick(ACCENT_HEXES) : 'auto',
      });
    }
  }

  return stack;
}

/* ==========================================================================
   OTF Vector Loading & Export Engine (SVG / PNG / Standalone HTML)
   ========================================================================== */

const otfCache = new Map<string, Promise<Font>>();

export function loadHistoryOtf(layerId: string): Promise<Font> {
  const cached = otfCache.get(layerId);
  if (cached) return cached;

  const promise = fetch(`/fonts/history/HistoryxsTRIAL-${layerId}.otf`)
    .then((res) => {
      if (!res.ok) {
        throw new Error(`Failed to load HistoryxsTRIAL-${layerId}.otf (${res.status})`);
      }
      return res.arrayBuffer();
    })
    .then((buf) => parse(buf))
    .catch((err) => {
      otfCache.delete(layerId);
      throw err;
    });

  otfCache.set(layerId, promise);
  return promise;
}

function getUsedLayerIds(items: HistoryCharItem[]): string[] {
  const ids = new Set<string>();
  for (const item of items) {
    if (item.char === ' ') continue;
    for (const layer of item.layers) {
      if (HISTORY_LAYER_MAP.has(layer.layerId)) {
        ids.add(layer.layerId);
      }
    }
  }
  return Array.from(ids);
}

interface VectorLayerPath {
  layerId: string;
  color: string;
  d: string;
}

interface VectorCharGroup {
  char: string;
  paths: VectorLayerPath[];
}

interface VectorLayoutResult {
  groups: VectorCharGroup[];
  minX: number;
  minY: number;
  width: number;
  height: number;
  pad: number;
}

async function buildVectorLayout(
  items: HistoryCharItem[],
  opts: HistoryExportOptions,
): Promise<VectorLayoutResult> {
  const usedIds = getUsedLayerIds(items);
  // Always load layer '01' for reliable space/metric fallback
  const idsToLoad = Array.from(new Set([...usedIds, '01']));
  const fonts = new Map<string, Font>();
  await Promise.all(
    idsToLoad.map(async (id) => {
      const font = await loadHistoryOtf(id);
      fonts.set(id, font);
    }),
  );

  const metricFont = fonts.get('01')!;
  const fontSize = opts.fontSize;
  const trackingPx = opts.trackingEm * fontSize;
  const groups: VectorCharGroup[] = [];

  let cursorX = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const metricGlyph = metricFont.charToGlyph(item.char);
    const scale = fontSize / metricFont.unitsPerEm;
    const advancePx = (metricGlyph.advanceWidth ?? metricFont.unitsPerEm * 0.5) * scale;

    if (item.char !== ' ' && item.layers.length > 0) {
      const paths: VectorLayerPath[] = [];

      // Paint back-to-front so index 0 (leftmost pill) renders on top in SVG & PNG
      for (let li = item.layers.length - 1; li >= 0; li -= 1) {
        const inst = item.layers[li];
        const font = fonts.get(inst.layerId);
        if (!font) continue;
        const path = font.getPath(item.char, cursorX, 0, fontSize);
        const d = path.toPathData(2);
        if (!d) continue;

        const bbox = path.getBoundingBox();
        if (
          Number.isFinite(bbox.x1) &&
          Number.isFinite(bbox.y1) &&
          Number.isFinite(bbox.x2) &&
          Number.isFinite(bbox.y2) &&
          (bbox.x2 > bbox.x1 || bbox.y2 > bbox.y1)
        ) {
          minX = Math.min(minX, bbox.x1);
          minY = Math.min(minY, bbox.y1);
          maxX = Math.max(maxX, bbox.x2);
          maxY = Math.max(maxY, bbox.y2);
        }

        paths.push({
          layerId: inst.layerId,
          color: resolveLayerColor(inst.color, opts.isDark),
          d,
        });
      }

      if (paths.length > 0) {
        groups.push({ char: item.char, paths });
      }
    }

    cursorX += advancePx + (i < items.length - 1 ? trackingPx : 0);
  }

  const pad = Math.max(24, Math.round(fontSize * 0.28));
  if (!Number.isFinite(minX)) {
    return { groups: [], minX: 0, minY: -fontSize, width: 200, height: fontSize + pad * 2, pad };
  }

  return {
    groups,
    minX,
    minY,
    width: Math.max(1, maxX - minX + pad * 2),
    height: Math.max(1, maxY - minY + pad * 2),
    pad,
  };
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportHistorySvg(
  items: HistoryCharItem[],
  opts: HistoryExportOptions,
): Promise<void> {
  const layout = await buildVectorLayout(items, opts);
  const vx = (layout.minX - layout.pad).toFixed(2);
  const vy = (layout.minY - layout.pad).toFixed(2);
  const vw = layout.width.toFixed(2);
  const vh = layout.height.toFixed(2);
  const bg = opts.isDark ? '#141414' : '#ffffff';

  const lines: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" width="${Math.ceil(layout.width)}" height="${Math.ceil(layout.height)}">`,
  ];

  if (opts.includeBackground) {
    lines.push(`  <rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="${bg}" />`);
  }

  for (const group of layout.groups) {
    lines.push(`  <g data-char="${escapeXmlAttr(group.char)}">`);
    for (const p of group.paths) {
      lines.push(
        `    <path data-layer="History-${p.layerId}" d="${p.d}" fill="${escapeXmlAttr(p.color)}" />`,
      );
    }
    lines.push('  </g>');
  }

  lines.push('</svg>');

  const blob = new Blob([lines.join('\n')], { type: 'image/svg+xml;charset=utf-8' });
  triggerBlobDownload(blob, 'history-lettering.svg');
}

export async function exportHistoryPng(
  items: HistoryCharItem[],
  opts: HistoryExportOptions,
): Promise<void> {
  const layout = await buildVectorLayout(items, opts);
  const maxDim = 4096;
  const rawScale = 3;
  const scale = Math.min(rawScale, maxDim / layout.width, maxDim / layout.height);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(layout.width * scale));
  canvas.height = Math.max(1, Math.round(layout.height * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  if (opts.includeBackground) {
    ctx.fillStyle = opts.isDark ? '#141414' : '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-(layout.minX - layout.pad), -(layout.minY - layout.pad));

  for (const group of layout.groups) {
    for (const p of group.paths) {
      ctx.fillStyle = p.color;
      ctx.fill(new Path2D(p.d));
    }
  }

  ctx.restore();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error('Failed to encode PNG'));
    }, 'image/png');
  });

  triggerBlobDownload(blob, 'history-lettering.png');
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function exportHistoryHtml(
  items: HistoryCharItem[],
  opts: HistoryExportOptions,
): Promise<void> {
  const usedIds = getUsedLayerIds(items).sort();
  const fontRules: string[] = [];

  await Promise.all(
    usedIds.map(async (id) => {
      const res = await fetch(`/fonts/title/HistoryxsTRIAL-${id}-v2.woff2`);
      if (!res.ok) {
        throw new Error(`Failed to load HistoryxsTRIAL-${id}-v2.woff2 (${res.status})`);
      }
      const b64 = arrayBufferToBase64(await res.arrayBuffer());
      fontRules.push(
        `@font-face { font-family: 'History-${id}'; src: url('data:font/woff2;base64,${b64}') format('woff2'); font-weight: 400; font-style: normal; font-display: block; }`,
      );
    }),
  );

  const bg = opts.isDark ? '#141414' : '#ffffff';
  const fg = opts.isDark ? '#f2f2f2' : '#111111';
  const plainText = items.map((i) => i.char).join('');

  const charHtml = items
    .map((item) => {
      if (item.char === ' ') {
        return `<span class="h-space">&nbsp;</span>`;
      }
      const safeChar = escapeHtml(item.char);
      const layersHtml = item.layers
        .map((layer, idx) => {
          const col = escapeHtml(resolveLayerColor(layer.color, opts.isDark));
          const hideCopy = idx > 0 ? ' aria-hidden="true"' : '';
          const zIndex = item.layers.length - idx;
          return `<span class="h-layer" style="font-family: 'History-${layer.layerId}', sans-serif; color: ${col}; z-index: ${zIndex};"${hideCopy}>${safeChar}</span>`;
        })
        .join('');
      return `<span class="h-char">${layersHtml}</span>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>History — ${escapeHtml(plainText)}</title>
  <style>
    ${fontRules.join('\n    ')}
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 48px;
      background: ${opts.includeBackground ? bg : 'transparent'};
      color: ${fg};
    }
    .h-word {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: center;
      font-size: ${Math.round(opts.fontSize)}px;
      line-height: 1.1;
      letter-spacing: ${opts.trackingEm.toFixed(3)}em;
    }
    .h-char {
      display: inline-grid;
      align-items: baseline;
      justify-items: center;
    }
    .h-layer {
      grid-area: 1 / 1;
      font-weight: 400;
      white-space: pre;
      user-select: text;
    }
    .h-space {
      display: inline-block;
      width: 0.34em;
    }
  </style>
</head>
<body>
  <div class="h-word" aria-label="${escapeHtml(plainText)}">${charHtml}</div>
</body>
</html>
`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(blob, 'history-lettering.html');
}
