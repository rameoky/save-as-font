import { isCutReady } from '../lib/loadPriority';

export interface VariableAxisSpec {
  tag: string;
  min: number;
  max: number;
  defaultValue: number;
  /** Which pointer coordinate or blend drives this axis */
  driver: 'x' | 'y' | 'diag' | 'antiDiag' | 'wave';
  /** Phase offset in radians for wave/segment axes */
  phase?: number;
}

export interface FontCutSpec {
  id: string;
  familyGroup: string;
  label: string;
  /** CSS font-family name(s). For History xsTRIAL, multiple layers are stacked with exact registration. */
  cssFamilies: string[];
  fontStyle?: 'normal' | 'italic';
  /** Base optical scale relative to Segmentor-01 (1.0) so all fonts stay proportional */
  scale: number;
  /** Optional per-character scale overrides (keyed by original title char: S,a,v,e,s,f,o,n,t) */
  perCharScale?: Partial<Record<string, number>>;
  /** Optional vertical baseline tweak in em (positive moves down, negative moves up) */
  yOffsetEm?: number;
  perCharYOffsetEm?: Partial<Record<string, number>>;
  /** Optional character replacement (e.g. Occlusion Grotesque has no uppercase 'S') */
  charOverrides?: Partial<Record<string, string>>;
  /** Optional left/right optical breathing room in em */
  perCharMarginLeftEm?: Partial<Record<string, number>>;
  perCharMarginRightEm?: Partial<Record<string, number>>;
  /** Relative optical width factor (~1.0 average) used to keep random combos balanced */
  widthWeight: number;
  /** Variable font axes modulated continuously by mouse position */
  axes?: VariableAxisSpec[];
}

/**
 * Segmentor VF calibrated dramatic-yet-contained axis pairs verified via CoreText
 * across 01–05 so every Segmentor cut visibly morphs with mouse X/Y without exploding.
 */
const SEGMENTOR_AXES_01: VariableAxisSpec[] = [
  { tag: 'GGGG', min: 0, max: 360, defaultValue: 0, driver: 'x' },
  { tag: 'DDDD', min: 0, max: 320, defaultValue: 0, driver: 'y' },
];

const SEGMENTOR_AXES_02: VariableAxisSpec[] = [
  { tag: 'AAAA', min: 0, max: 620, defaultValue: 0, driver: 'x' },
  { tag: 'GGGG', min: 0, max: 520, defaultValue: 0, driver: 'y' },
];

const SEGMENTOR_AXES_03: VariableAxisSpec[] = [
  { tag: 'BBBB', min: 0, max: 920, defaultValue: 0, driver: 'x' },
  { tag: 'GGGG', min: 0, max: 920, defaultValue: 0, driver: 'y' },
];

const SEGMENTOR_AXES_04: VariableAxisSpec[] = [
  { tag: 'GGGG', min: 0, max: 880, defaultValue: 0, driver: 'x' },
  { tag: 'AAAA', min: 0, max: 700, defaultValue: 0, driver: 'y' },
];

const SEGMENTOR_AXES_05: VariableAxisSpec[] = [
  { tag: 'GGGG', min: 0, max: 680, defaultValue: 0, driver: 'x' },
  { tag: 'DDDD', min: 0, max: 520, defaultValue: 0, driver: 'y' },
];

/**
 * Modular History xsTRIAL layer catalog (Peter Bil'ak / Typotheque).
 * All 21 layers share identical horizontal metrics and baseline so any compatible
 * skeleton + serif + ornament stack aligns with subpixel precision.
 */
interface HistoryBaseDef {
  layer: string;
  name: string;
  scale: number;
  widthWeight: number;
  compatibleSerifs: string[];
  compatibleAccents: string[];
}

const HISTORY_BASES: HistoryBaseDef[] = [
  { layer: 'Title-History01', name: '01 Hairline', scale: 0.96, widthWeight: 1.0, compatibleSerifs: ['Title-History08', 'Title-History09', 'Title-History10'], compatibleAccents: ['Title-History13', 'Title-History06'] },
  { layer: 'Title-History02', name: '02 Didone', scale: 0.96, widthWeight: 1.0, compatibleSerifs: ['Title-History08', 'Title-History09', 'Title-History10', 'Title-History11'], compatibleAccents: ['Title-History13', 'Title-History16'] },
  { layer: 'Title-History03', name: '03 Stencil', scale: 0.96, widthWeight: 1.0, compatibleSerifs: ['Title-History08', 'Title-History09', 'Title-History10', 'Title-History11'], compatibleAccents: ['Title-History01', 'Title-History06', 'Title-History13'] },
  { layer: 'Title-History04', name: '04 Bold Sans', scale: 0.96, widthWeight: 1.05, compatibleSerifs: ['Title-History08', 'Title-History09', 'Title-History11'], compatibleAccents: ['Title-History13'] },
  { layer: 'Title-History05', name: '05 Rounded', scale: 0.95, widthWeight: 1.08, compatibleSerifs: ['Title-History11'], compatibleAccents: ['Title-History13'] },
  { layer: 'Title-History06', name: '06 Dotted', scale: 0.96, widthWeight: 1.0, compatibleSerifs: ['Title-History08', 'Title-History10'], compatibleAccents: ['Title-History01', 'Title-History13'] },
  { layer: 'Title-History07', name: '07 Pixel', scale: 0.96, widthWeight: 1.02, compatibleSerifs: ['Title-History10', 'Title-History11'], compatibleAccents: ['Title-History13'] },
  { layer: 'Title-History12', name: '12 Textured', scale: 0.96, widthWeight: 1.05, compatibleSerifs: ['Title-History08', 'Title-History09', 'Title-History11'], compatibleAccents: ['Title-History13'] },
  { layer: 'Title-History13', name: '13 Shadow', scale: 0.95, widthWeight: 1.08, compatibleSerifs: ['Title-History08', 'Title-History11'], compatibleAccents: ['Title-History02', 'Title-History04', 'Title-History14'] },
  { layer: 'Title-History14', name: '14 Inline', scale: 0.96, widthWeight: 1.04, compatibleSerifs: ['Title-History08', 'Title-History09', 'Title-History10'], compatibleAccents: ['Title-History13'] },
  { layer: 'Title-History15', name: '15 Striped', scale: 0.96, widthWeight: 1.05, compatibleSerifs: ['Title-History08', 'Title-History09', 'Title-History11'], compatibleAccents: ['Title-History13'] },
  { layer: 'Title-History16', name: '16 Outline', scale: 0.95, widthWeight: 1.08, compatibleSerifs: ['Title-History08', 'Title-History10'], compatibleAccents: ['Title-History13'] },
  { layer: 'Title-History18', name: '18 Baroque Line', scale: 0.82, widthWeight: 1.15, compatibleSerifs: [], compatibleAccents: ['Title-History20'] },
  { layer: 'Title-History19', name: '19 Baroque Solid', scale: 0.78, widthWeight: 1.18, compatibleSerifs: [], compatibleAccents: [] },
  { layer: 'Title-History20', name: '20 Baroque Dots', scale: 0.82, widthWeight: 1.15, compatibleSerifs: [], compatibleAccents: ['Title-History18'] },
  { layer: 'Title-History21', name: '21 Baroque Hatch', scale: 0.8, widthWeight: 1.16, compatibleSerifs: [], compatibleAccents: ['Title-History18', 'Title-History20'] },
];

/**
 * Dynamically composes a random 2- or 3-layer History xsTRIAL glyph stack
 * (base skeleton + compatible serifs and/or shadow/swash accent).
 */
export function buildRandomHistoryCut(): FontCutSpec {
  const base = HISTORY_BASES[Math.floor(Math.random() * HISTORY_BASES.length)];
  const layers = [base.layer];
  const labelParts = [base.name.slice(0, 2)];

  // Add a serif layer ~80% of the time when compatible serifs exist
  if (base.compatibleSerifs.length > 0 && Math.random() < 0.82) {
    const serif = base.compatibleSerifs[Math.floor(Math.random() * base.compatibleSerifs.length)];
    layers.push(serif);
    labelParts.push(serif.slice(-2));
  }

  // Add a second accent/shadow/swash layer ~50% of the time
  if (base.compatibleAccents.length > 0 && Math.random() < 0.52) {
    const accent = base.compatibleAccents[Math.floor(Math.random() * base.compatibleAccents.length)];
    if (!layers.includes(accent)) {
      layers.push(accent);
      labelParts.push(accent.slice(-2));
    }
  }

  const isBaroque = base.scale < 0.85;

  return {
    id: `history-${labelParts.join('+')}`,
    familyGroup: 'History xsTRIAL',
    label: `History ${labelParts.join('+')}`,
    cssFamilies: layers,
    scale: base.scale,
    widthWeight: base.widthWeight,
    perCharScale: isBaroque
      ? { a: 0.82, v: 0.82, n: 0.72, t: 0.82 }
      : { o: 0.88, n: 0.9 },
    yOffsetEm: isBaroque ? -0.03 : 0,
  };
}

/**
 * Full calibrated catalog covering all 26 font families from the insptype set.
 * Multi-cut families expose every distinct cut so both font and style randomize.
 */
export const TITLE_FONT_GROUPS: Record<string, FontCutSpec[]> = {
  'BD Geminis': [
    {
      id: 'bd-geminis',
      familyGroup: 'BD Geminis',
      label: 'BD Geminis',
      cssFamilies: ['Title-BDGeminis'],
      scale: 0.98,
      widthWeight: 0.98,
    },
  ],
  CMC7: [
    {
      id: 'cmc7',
      familyGroup: 'CMC7',
      label: 'CMC7',
      cssFamilies: ['Title-CMC7'],
      scale: 1.0,
      widthWeight: 1.08,
    },
  ],
  'Exposure Trial': [
    {
      id: 'exposure-var',
      familyGroup: 'Exposure Trial',
      label: 'Exposure VAR',
      cssFamilies: ['Title-ExposureVAR'],
      scale: 1.1,
      perCharScale: { S: 1.06, f: 1.04, t: 1.08 },
      widthWeight: 0.96,
      axes: [{ tag: 'EXPO', min: -100, max: 100, defaultValue: 0, driver: 'x' }],
    },
  ],
  'Exposure Italic Trial': [
    {
      id: 'exposure-italic-var',
      familyGroup: 'Exposure Italic Trial',
      label: 'Exposure Italic VAR',
      cssFamilies: ['Title-ExposureItalicVAR'],
      fontStyle: 'italic',
      scale: 1.1,
      perCharScale: { S: 1.06, f: 0.86, t: 1.06 },
      perCharYOffsetEm: { f: -0.14 },
      widthWeight: 0.94,
      axes: [{ tag: 'EXPO', min: -100, max: 100, defaultValue: 0, driver: 'y' }],
    },
  ],
  Fungal: [
    {
      id: 'fungal-vf',
      familyGroup: 'Fungal',
      label: 'Fungal VF',
      cssFamilies: ['Title-FungalVF'],
      scale: 1.06,
      widthWeight: 0.98,
      axes: [
        { tag: 'THCK', min: 40, max: 440, defaultValue: 220, driver: 'y' },
        { tag: 'grow', min: 0, max: 190, defaultValue: 80, driver: 'x' },
      ],
    },
  ],
  'LTR Beowolf': [
    {
      id: 'beowolf-r20',
      familyGroup: 'LTR Beowolf',
      label: 'LTR Beowolf R20',
      cssFamilies: ['Title-BeowolfR20'],
      scale: 1.26,
      widthWeight: 0.88,
    },
    {
      id: 'beowolf-r21',
      familyGroup: 'LTR Beowolf',
      label: 'LTR Beowolf R21',
      cssFamilies: ['Title-BeowolfR21'],
      scale: 1.25,
      widthWeight: 0.9,
    },
    {
      id: 'beowolf-r22',
      familyGroup: 'LTR Beowolf',
      label: 'LTR Beowolf R22',
      cssFamilies: ['Title-BeowolfR22'],
      scale: 1.25,
      widthWeight: 0.92,
    },
    {
      id: 'beowolf-r23',
      familyGroup: 'LTR Beowolf',
      label: 'LTR Beowolf R23',
      cssFamilies: ['Title-BeowolfR23'],
      scale: 1.25,
      widthWeight: 0.93,
    },
    {
      id: 'beowolf-r24',
      familyGroup: 'LTR Beowolf',
      label: 'LTR Beowolf R24',
      cssFamilies: ['Title-BeowolfR24'],
      scale: 1.22,
      widthWeight: 0.95,
    },
  ],
  Menschenalphabet: [
    {
      id: 'menschenalphabet',
      familyGroup: 'Menschenalphabet',
      label: 'Menschenalphabet',
      cssFamilies: ['Title-Menschenalphabet'],
      scale: 1.02,
      widthWeight: 0.96,
    },
  ],
  Metropolitaines: [
    {
      id: 'metropolitaines',
      familyGroup: 'Metropolitaines',
      label: 'Metropolitaines',
      cssFamilies: ['Title-Metropolitaines'],
      scale: 1.0,
      widthWeight: 1.04,
    },
  ],
  'Occlusion Grotesque': [
    {
      id: 'occlusion-y0',
      familyGroup: 'Occlusion Grotesque',
      label: 'Occlusion Year 0',
      cssFamilies: ['Title-OcclusionY0'],
      charOverrides: { S: 's' },
      scale: 1.05,
      perCharScale: { S: 1.32, f: 0.98, t: 1.02 },
      widthWeight: 0.92,
    },
    {
      id: 'occlusion-y1',
      familyGroup: 'Occlusion Grotesque',
      label: 'Occlusion Year 1',
      cssFamilies: ['Title-OcclusionY1'],
      charOverrides: { S: 's' },
      scale: 1.03,
      perCharScale: { S: 1.3, f: 0.98, t: 1.02 },
      widthWeight: 0.98,
    },
    {
      id: 'occlusion-y2',
      familyGroup: 'Occlusion Grotesque',
      label: 'Occlusion Year 2',
      cssFamilies: ['Title-OcclusionY2'],
      charOverrides: { S: 's' },
      scale: 1.0,
      perCharScale: { S: 1.28, f: 0.98, t: 1.0 },
      widthWeight: 1.04,
    },
    {
      id: 'occlusion-y3',
      familyGroup: 'Occlusion Grotesque',
      label: 'Occlusion Year 3',
      cssFamilies: ['Title-OcclusionY3'],
      charOverrides: { S: 's' },
      scale: 0.99,
      perCharScale: { S: 1.26, f: 0.98, t: 1.0 },
      widthWeight: 1.08,
    },
    {
      id: 'occlusion-y4',
      familyGroup: 'Occlusion Grotesque',
      label: 'Occlusion Year 4',
      cssFamilies: ['Title-OcclusionY4'],
      charOverrides: { S: 's' },
      scale: 0.98,
      perCharScale: { S: 1.24, f: 0.98, t: 1.0 },
      widthWeight: 1.12,
    },
  ],
  Pinewood: [
    {
      id: 'pinewood',
      familyGroup: 'Pinewood',
      label: 'Pinewood',
      cssFamilies: ['Title-Pinewood'],
      scale: 1.0,
      widthWeight: 0.96,
    },
  ],
  PingPong: [
    {
      id: 'pingpong',
      familyGroup: 'PingPong',
      label: 'PingPong',
      cssFamilies: ['Title-PingPong'],
      scale: 1.04,
      perCharScale: { S: 1.12, o: 1.02 },
      widthWeight: 0.94,
    },
  ],
  Ouvrières: [
    {
      id: 'ouvrieres-gx',
      familyGroup: 'Ouvrières',
      label: 'Ouvrières GX',
      cssFamilies: ['Title-OuvrieresGX'],
      charOverrides: { n: 'N' },
      scale: 1.01,
      perCharScale: { n: 0.9 },
      yOffsetEm: -0.03,
      widthWeight: 1.04,
      axes: [
        { tag: 'FRMT', min: 100, max: 520, defaultValue: 100, driver: 'x' },
        { tag: 'wght', min: 100, max: 900, defaultValue: 400, driver: 'y' },
      ],
    },
  ],
  'Data 70': [
    {
      id: 'data70',
      familyGroup: 'Data 70',
      label: 'Data 70',
      cssFamilies: ['Title-Data70'],
      scale: 1.09,
      perCharScale: { v: 1.08, a: 1.12, e: 1.12, o: 1.12, n: 1.12 },
      widthWeight: 0.78,
    },
  ],
  Venice: [
    {
      id: 'venice',
      familyGroup: 'Venice',
      label: 'Venice',
      cssFamilies: ['Title-Venice'],
      scale: 1.18,
      perCharScale: { v: 0.86, e: 0.96, f: 0.96, n: 0.98, t: 0.58 },
      perCharYOffsetEm: { a: -0.09, e: -0.22, f: -0.24, t: 0.1 },
      widthWeight: 1.06,
    },
  ],
  'Segmentor 01': [
    {
      id: 'segmentor-01',
      familyGroup: 'Segmentor 01',
      label: 'Segmentor 01',
      cssFamilies: ['Title-Segmentor01'],
      scale: 1.0,
      widthWeight: 0.96,
      axes: SEGMENTOR_AXES_01,
    },
  ],
  'Segmentor 02': [
    {
      id: 'segmentor-02',
      familyGroup: 'Segmentor 02',
      label: 'Segmentor 02',
      cssFamilies: ['Title-Segmentor02'],
      scale: 1.0,
      widthWeight: 0.96,
      axes: SEGMENTOR_AXES_02,
    },
  ],
  'Segmentor 03': [
    {
      id: 'segmentor-03',
      familyGroup: 'Segmentor 03',
      label: 'Segmentor 03',
      cssFamilies: ['Title-Segmentor03'],
      scale: 1.0,
      widthWeight: 0.98,
      axes: SEGMENTOR_AXES_03,
    },
  ],
  'Segmentor 04': [
    {
      id: 'segmentor-04',
      familyGroup: 'Segmentor 04',
      label: 'Segmentor 04',
      cssFamilies: ['Title-Segmentor04'],
      scale: 0.92,
      perCharScale: { S: 0.86, s: 0.86, o: 0.78, f: 0.82 },
      perCharYOffsetEm: { f: -0.1 },
      widthWeight: 1.05,
      axes: SEGMENTOR_AXES_04,
    },
  ],
  'Segmentor 05': [
    {
      id: 'segmentor-05',
      familyGroup: 'Segmentor 05',
      label: 'Segmentor 05',
      cssFamilies: ['Title-Segmentor05'],
      scale: 1.0,
      widthWeight: 0.96,
      axes: SEGMENTOR_AXES_05,
    },
  ],
  'Lettres Fantastiques': [
    {
      id: 'lettres-fantastiques',
      familyGroup: 'Lettres Fantastiques',
      label: 'Lettres Fantastiques',
      cssFamilies: ['Title-LettresFantastiques'],
      scale: 1.04,
      perCharScale: { v: 0.84, f: 0.78, t: 0.86 },
      widthWeight: 1.02,
    },
  ],
  'Champ Fleury': [
    {
      id: 'champ-fleury',
      familyGroup: 'Champ Fleury',
      label: 'Champ Fleury',
      cssFamilies: ['Title-ChampFleury'],
      scale: 1.05,
      perCharScale: { a: 0.86, v: 0.86, n: 0.88 },
      widthWeight: 1.02,
    },
  ],
  'Architectonisches Alphabet': [
    {
      id: 'architectonisches',
      familyGroup: 'Architectonisches Alphabet',
      label: 'Architectonisches Alphabet',
      cssFamilies: ['Title-Architectonisches'],
      scale: 1.02,
      perCharScale: { a: 0.86, v: 0.86, n: 0.86, t: 0.88 },
      widthWeight: 1.02,
    },
  ],
  'Alphabet Diabolique': [
    {
      id: 'alphabet-diabolique',
      familyGroup: 'Alphabet Diabolique',
      label: 'Alphabet Diabolique',
      cssFamilies: ['Title-AlphabetDiabolique'],
      scale: 0.9,
      perCharScale: { S: 0.86, s: 0.86, v: 0.74, e: 0.86, f: 0.72, n: 0.86 },
      perCharYOffsetEm: { S: -0.05, s: -0.05, v: -0.04, f: -0.03 },
      widthWeight: 1.08,
    },
  ],
  'kaik Berlin': [
    {
      id: 'kaik-berlin',
      familyGroup: 'kaik Berlin',
      label: 'kaik Berlin',
      cssFamilies: ['Title-KaikBerlin'],
      scale: 1.0,
      perCharScale: { a: 0.66, v: 0.56, f: 0.62, n: 0.64 },
      perCharYOffsetEm: { f: -0.2 },
      widthWeight: 1.06,
    },
  ],
};

/** All group names eligible for random selection (includes dynamic multi-layer History xsTRIAL) */
export const ALL_FAMILY_GROUP_NAMES: string[] = [
  ...Object.keys(TITLE_FONT_GROUPS),
  'History xsTRIAL',
];

/** All CSS font-family names to warm up via document.fonts.load() */
export const ALL_PRELOAD_FONT_FAMILIES: string[] = [
  ...Object.values(TITLE_FONT_GROUPS).flatMap((cuts) => cuts.flatMap((c) => c.cssFamilies)),
  ...Array.from({ length: 21 }, (_, i) => `Title-History${String(i + 1).padStart(2, '0')}`),
];

/** Maps each title CSS font-family to its .woff2 path under /fonts/title/ */
export const TITLE_FONT_FILE_MAP: Record<string, string> = {
  'Title-BDGeminis': '/fonts/title/BD-Geminis.woff2',
  'Title-CMC7': '/fonts/title/Cmc7.woff2',
  'Title-ExposureVAR': '/fonts/title/ExposureTrialVAR.woff2',
  'Title-ExposureItalicVAR': '/fonts/title/ExposureTrialVAR-Italic.woff2',
  'Title-FungalVF': '/fonts/title/FungalVF.woff2',
  'Title-BeowolfR20': '/fonts/title/LTRBeowolf-R20.woff2',
  'Title-BeowolfR21': '/fonts/title/LTRBeowolf-R21.woff2',
  'Title-BeowolfR22': '/fonts/title/LTRBeowolf-R22.woff2',
  'Title-BeowolfR23': '/fonts/title/LTRBeowolf-R23.woff2',
  'Title-BeowolfR24': '/fonts/title/LTRBeowolf-R24.woff2',
  'Title-Menschenalphabet': '/fonts/title/Menschenalphabet.woff2',
  'Title-Metropolitaines': '/fonts/title/Metropolitaines-Regular.woff2',
  'Title-OcclusionY0': '/fonts/title/OcclusionGrotesque-Year0.woff2',
  'Title-OcclusionY1': '/fonts/title/OcclusionGrotesque-Year1.woff2',
  'Title-OcclusionY2': '/fonts/title/OcclusionGrotesque-Year2.woff2',
  'Title-OcclusionY3': '/fonts/title/OcclusionGrotesque-Year3.woff2',
  'Title-OcclusionY4': '/fonts/title/OcclusionGrotesque-Year4.woff2',
  'Title-Pinewood': '/fonts/title/Pinewood.woff2',
  'Title-PingPong': '/fonts/title/PingPong-Regular.woff2',
  'Title-OuvrieresGX': '/fonts/title/OuvrieresGX.woff2',
  'Title-Data70': '/fonts/title/Data70.woff2',
  'Title-Venice': '/fonts/title/Venice.woff2',
  'Title-Segmentor01': '/fonts/title/TRIAL-PlainText-Segmentor-01VF.woff2',
  'Title-Segmentor02': '/fonts/title/TRIAL-PlainText-Segmentor-02VF.woff2',
  'Title-Segmentor03': '/fonts/title/TRIAL-PlainText-Segmentor-03VF.woff2',
  'Title-Segmentor04': '/fonts/title/TRIAL-PlainText-Segmentor-04VF.woff2',
  'Title-Segmentor05': '/fonts/title/TRIAL-PlainText-Segmentor-05VF.woff2',
  'Title-LettresFantastiques': '/fonts/title/LettresFantastiques-Regular.woff2',
  'Title-ChampFleury': '/fonts/title/ChampFleury-Regular.woff2',
  'Title-Architectonisches': '/fonts/title/ArchitectonischesAlphabet.woff2',
  'Title-AlphabetDiabolique': '/fonts/title/AlphabetDiabolique.woff2',
  'Title-KaikBerlin': '/fonts/title/KaikBerlin-Regular.woff2',
  ...Object.fromEntries(
    Array.from({ length: 21 }, (_, i) => {
      const n = String(i + 1).padStart(2, '0');
      return [`Title-History${n}`, `/fonts/title/HistoryxsTRIAL-${n}-v2.woff2`];
    }),
  ),
};

/**
 * Normalizes any custom character for a specific font cut so fonts that only
 * carry lowercase glyphs (e.g. Occlusion Grotesque) or require overrides render cleanly.
 */
export function normalizeCharForCut(cut: FontCutSpec, ch: string): string {
  if (cut.charOverrides && ch in cut.charOverrides) {
    return cut.charOverrides[ch] ?? ch;
  }
  if (cut.familyGroup === 'Occlusion Grotesque' && /^[A-Z]$/.test(ch)) {
    return ch.toLowerCase();
  }
  return ch;
}

export interface TitleToken {
  type: 'letter' | 'space';
  char: string;
  slotIndex?: number;
}

export const TITLE_TEXT = 'Save as font';

export const TITLE_TOKENS: TitleToken[] = (() => {
  const tokens: TitleToken[] = [];
  let slot = 0;
  for (const ch of TITLE_TEXT) {
    if (ch === ' ') {
      tokens.push({ type: 'space', char: ' ' });
    } else {
      tokens.push({ type: 'letter', char: ch, slotIndex: slot });
      slot += 1;
    }
  }
  return tokens;
})();

export const TITLE_LETTER_COUNT = TITLE_TOKENS.filter((t) => t.type === 'letter').length;

/** Initial letter-by-letter lineup matching Figma Frame 3 (node 47:131) */
export const INITIAL_FIGMA_CUTS: FontCutSpec[] = [
  TITLE_FONT_GROUPS['Segmentor 01'][0],        // S
  TITLE_FONT_GROUPS['Ouvrières'][0],           // a
  TITLE_FONT_GROUPS['Data 70'][0],             // v
  TITLE_FONT_GROUPS['Pinewood'][0],            // e
  TITLE_FONT_GROUPS['Occlusion Grotesque'][2], // a (Year 2)
  TITLE_FONT_GROUPS['LTR Beowolf'][3],         // s (R23)
  TITLE_FONT_GROUPS['CMC7'][0],                // f
  TITLE_FONT_GROUPS['PingPong'][0],            // o
  TITLE_FONT_GROUPS['Metropolitaines'][0],     // n
  TITLE_FONT_GROUPS['Menschenalphabet'][0],    // t
];

/** Priority 0: the 10 unique CSS families rendered in the initial hero title */
export const INITIAL_HERO_FONT_FAMILIES: string[] = Array.from(
  new Set(INITIAL_FIGMA_CUTS.flatMap((c) => c.cssFamilies)),
);

/** Approximate compressed .woff2 byte sizes used to warm smallest swap fonts first */
const APPROX_FONT_ORDER: Record<string, number> = {
  'Title-History11': 3.1,
  'Title-Segmentor05': 3.1,
  'Title-History10': 3.2,
  'Title-History09': 3.9,
  'Title-Segmentor02': 4.5,
  'Title-Segmentor04': 4.5,
  'Title-Segmentor03': 4.6,
  'Title-History07': 4.8,
  'Title-History08': 4.8,
  'Title-History03': 4.9,
  'Title-History06': 4.9,
  'Title-History04': 5.3,
  'Title-History02': 5.6,
  'Title-History17': 5.7,
  'Title-History01': 6.2,
  'Title-History05': 6.4,
  'Title-History13': 6.7,
  'Title-Venice': 7.4,
  'Title-OcclusionY0': 7.9,
  'Title-OcclusionY1': 7.9,
  'Title-OcclusionY4': 7.9,
  'Title-OcclusionY3': 8.2,
  'Title-History19': 9.5,
  'Title-History14': 10.0,
  'Title-History16': 10.0,
  'Title-History18': 10.0,
  'Title-BDGeminis': 10.6,
  'Title-LettresFantastiques': 11.8,
  'Title-BeowolfR20': 13.0,
  'Title-KaikBerlin': 14.5,
  'Title-History15': 16.0,
  'Title-History20': 16.0,
  'Title-ChampFleury': 16.9,
  'Title-History21': 27.0,
  'Title-History12': 88.0,
  'Title-AlphabetDiabolique': 115.9,
  'Title-BeowolfR21': 150.0,
  'Title-BeowolfR22': 169.0,
  'Title-BeowolfR24': 205.0,
  'Title-ExposureVAR': 211.3,
  'Title-ExposureItalicVAR': 218.8,
  'Title-FungalVF': 254.9,
  'Title-Architectonisches': 308.7,
};

/** Priority 1: remaining hero swap fonts sorted smallest-first for snappy interactivity */
export const REMAINING_HERO_FONT_FAMILIES: string[] = Array.from(
  new Set(ALL_PRELOAD_FONT_FAMILIES.filter((f) => !INITIAL_HERO_FONT_FAMILIES.includes(f))),
).sort((a, b) => (APPROX_FONT_ORDER[a] ?? 50) - (APPROX_FONT_ORDER[b] ?? 50));

/**
 * Picks a random FontCutSpec while avoiding immediate repeats, preventing adjacent
 * letters from sharing a family group, and gently steering total width near target.
 * When `onlyLoaded` is true, prefers cuts whose fonts are already loaded to avoid flash.
 */
export function pickRandomCut(options: {
  avoidIds?: string[];
  avoidGroups?: string[];
  preferNarrower?: boolean;
  preferWider?: boolean;
  onlyLoaded?: boolean;
}): FontCutSpec {
  const {
    avoidIds = [],
    avoidGroups = [],
    preferNarrower = false,
    preferWider = false,
    onlyLoaded = false,
  } = options;

  const loadedPool = onlyLoaded
    ? Object.values(TITLE_FONT_GROUPS)
        .flat()
        .filter((c) => isCutReady(c.cssFamilies))
    : null;

  if (onlyLoaded && loadedPool && loadedPool.length > 0) {
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const candidate = loadedPool[Math.floor(Math.random() * loadedPool.length)];
      if (avoidGroups.includes(candidate.familyGroup) && attempt < 16) continue;
      if (avoidIds.includes(candidate.id) && attempt < 18) continue;
      if (preferNarrower && candidate.widthWeight > 1.06 && attempt < 14) continue;
      if (preferWider && candidate.widthWeight < 0.96 && attempt < 14) continue;
      return candidate;
    }
    return loadedPool[Math.floor(Math.random() * loadedPool.length)];
  }

  // Give History xsTRIAL a rich representation (~8% chance per letter)
  // while keeping all 26 families well-represented.
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const groupName =
      ALL_FAMILY_GROUP_NAMES[Math.floor(Math.random() * ALL_FAMILY_GROUP_NAMES.length)];

    if (avoidGroups.includes(groupName) && attempt < 16) continue;

    const candidate =
      groupName === 'History xsTRIAL'
        ? buildRandomHistoryCut()
        : (() => {
            const cuts = TITLE_FONT_GROUPS[groupName];
            return cuts[Math.floor(Math.random() * cuts.length)];
          })();

    if (avoidIds.includes(candidate.id) && attempt < 18) continue;
    if (preferNarrower && candidate.widthWeight > 1.06 && attempt < 14) continue;
    if (preferWider && candidate.widthWeight < 0.96 && attempt < 14) continue;

    return candidate;
  }

  return buildRandomHistoryCut();
}

/**
 * Computes CSS font-variation-settings string for a cut given normalized pointer
 * position (nx, ny) in [0, 1] and the letter slot index.
 */
export function computeVariationSettings(
  cut: FontCutSpec,
  nx: number,
  ny: number,
  slotIndex: number,
  useDefault = false,
): string | undefined {
  if (!cut.axes || cut.axes.length === 0) return undefined;

  const parts = cut.axes.map((axis) => {
    let val: number;
    if (useDefault) {
      val = axis.defaultValue;
    } else {
      let t = 0.5;
      const slotOffset = (slotIndex * 0.13) % 1;
      if (axis.driver === 'x') {
        t = Math.min(1, Math.max(0, nx));
      } else if (axis.driver === 'y') {
        t = Math.min(1, Math.max(0, ny));
      } else if (axis.driver === 'diag') {
        t = Math.min(1, Math.max(0, (nx + ny) * 0.5));
      } else if (axis.driver === 'antiDiag') {
        t = Math.min(1, Math.max(0, (nx + (1 - ny)) * 0.5));
      } else {
        // Organic wave across Segmentor's 9 segment axes driven by both X & Y
        const phase = (axis.phase ?? 0) + slotOffset * Math.PI * 2;
        const angle = nx * Math.PI * 2.4 + ny * Math.PI * 1.6 + phase;
        t = 0.5 + 0.5 * Math.sin(angle);
      }
      val = axis.min + (axis.max - axis.min) * t;
    }
    return `'${axis.tag}' ${Math.round(val * 10) / 10}`;
  });

  return parts.join(', ');
}
