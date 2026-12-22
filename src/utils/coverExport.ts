import { TITLE_FONT_FILE_MAP, type FontCutSpec } from '../data/titleFonts';

export interface ExportGlyph {
  char: string;
  cut: FontCutSpec;
  x: number; // px in export width coordinate space
  y: number; // line top px in export height coordinate space
  lineHeight: number;
  baseFontSize: number;
  combinedScale: number;
  yOffsetEm: number;
  fontWeight: number;
  fontVariationSettings?: string;
}

export interface ExportCoverParams {
  width: number;
  height: number;
  scale: 1 | 2;
  backgroundColor: string;
  transparentBg: boolean;
  textColor: string;
  glyphs: ExportGlyph[];
}

const fontDataUriCache = new Map<string, string>();

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function resolveAssetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return `${normalizedBase}${cleanPath}`;
}

async function getFontDataUri(family: string): Promise<string | null> {
  const cached = fontDataUriCache.get(family);
  if (cached) return cached;

  const filePath = TITLE_FONT_FILE_MAP[family];
  if (!filePath) return null;

  const res = await fetch(resolveAssetUrl(filePath));
  if (!res.ok) return null;
  const buf = await res.arrayBuffer();
  const dataUri = `data:font/woff2;base64,${arrayBufferToBase64(buf)}`;
  fontDataUriCache.set(family, dataUri);
  return dataUri;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isVariableFamily(family: string): boolean {
  return (
    family === 'Title-ExposureVAR' ||
    family === 'Title-ExposureItalicVAR' ||
    family === 'Title-FungalVF' ||
    family === 'Title-OuvrieresGX' ||
    family.startsWith('Title-Segmentor')
  );
}

function renderGlyphHtml(g: ExportGlyph): string {
  const isLayered = g.cut.cssFamilies.length > 1;
  const fvsRule = g.fontVariationSettings
    ? `font-variation-settings:${escapeXml(g.fontVariationSettings)};`
    : '';
  const transformRule = g.yOffsetEm !== 0 ? `transform:translateY(${g.yOffsetEm.toFixed(4)}em);` : '';
  const styleRule = `font-style:${g.cut.fontStyle ?? 'normal'};`;
  const weightRule = `font-weight:${g.fontWeight};`;
  const sizeRule = `font-size:${g.combinedScale.toFixed(4)}em;`;
  const charEsc = escapeXml(g.char);

  const inner = isLayered
    ? `<span style="display:inline-grid;align-items:baseline;justify-items:start;line-height:0;">${g.cut.cssFamilies
        .map(
          (fam) =>
            `<span style="grid-area:1/1;display:inline-block;line-height:0;font-family:'${escapeXml(fam)}';">${charEsc}</span>`,
        )
        .join('')}</span>`
    : charEsc;

  const glyphFamily = isLayered ? '' : `font-family:'${escapeXml(g.cut.cssFamilies[0])}';`;

  return `<span style="position:absolute;left:0;top:${g.y.toFixed(2)}px;height:${g.lineHeight.toFixed(2)}px;display:inline-flex;align-items:baseline;transform:translate3d(${g.x.toFixed(2)}px,0,0);font-size:${g.baseFontSize.toFixed(2)}px;line-height:0;"><span style="display:inline-block;width:0;height:0.86em;flex:0 0 0;"></span><span style="display:inline-block;flex-shrink:0;line-height:0;vertical-align:baseline;white-space:nowrap;text-rendering:geometricPrecision;${glyphFamily}${sizeRule}${styleRule}${weightRule}${fvsRule}${transformRule}">${inner}</span></span>`;
}

/**
 * Renders the exact cover composition (including live variable font axes and layered
 * History cuts) via an embedded-font SVG foreignObject onto a high-res canvas PNG.
 */
export async function exportCoverPng(params: ExportCoverParams): Promise<void> {
  const { width, height, scale, backgroundColor, transparentBg, textColor, glyphs } = params;

  const usedFamilies = Array.from(new Set(glyphs.flatMap((g) => g.cut.cssFamilies)));
  const fontRules: string[] = [];

  await Promise.all(
    usedFamilies.map(async (family) => {
      const dataUri = await getFontDataUri(family);
      if (!dataUri) return;
      const weight = isVariableFamily(family) ? '100 900' : '400';
      const style = family === 'Title-ExposureItalicVAR' ? 'italic' : 'normal';
      fontRules.push(
        `@font-face{font-family:'${family}';src:url('${dataUri}') format('woff2');font-weight:${weight};font-style:${style};}`,
      );
    }),
  );

  const bgCss = transparentBg ? 'transparent' : backgroundColor;
  const htmlContent = glyphs.map(renderGlyphHtml).join('');

  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject x="0" y="0" width="${width}" height="${height}"><div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${width}px;height:${height}px;overflow:hidden;background:${escapeXml(bgCss)};color:${escapeXml(textColor)};margin:0;padding:0;box-sizing:border-box;"><style>${fontRules.join('')}</style>${htmlContent}</div></foreignObject></svg>`;

  const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;

  const img = new Image();
  img.width = width;
  img.height = height;

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to rasterize SVG cover'));
    img.src = svgDataUrl;
  });

  if (typeof img.decode === 'function') {
    await img.decode().catch(() => {});
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not create 2D export context');
  }

  if (!transparentBg) {
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) {
    throw new Error('PNG encoding failed');
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `save-as-font-cover-${canvas.width}x${canvas.height}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
