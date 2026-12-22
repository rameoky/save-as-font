import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  ALL_FAMILY_GROUP_NAMES,
  INITIAL_FIGMA_CUTS,
  INITIAL_HERO_FONT_FAMILIES,
  REMAINING_HERO_FONT_FAMILIES,
  TITLE_FONT_GROUPS,
  buildRandomHistoryCut,
  computeVariationSettings,
  normalizeCharForCut,
  pickRandomCut,
  type FontCutSpec,
} from '../data/titleFonts';
import {
  isHeroAllReady,
  markHeroAllReady,
  markHeroInitialReady,
  markTitleFontLoaded,
} from '../lib/loadPriority';
import { exportCoverPng, type ExportGlyph } from '../utils/coverExport';
import './CoverStudio.css';

interface CoverFormatPreset {
  id: string;
  label: string;
  width: number;
  height: number;
}

const FORMAT_PRESETS: readonly CoverFormatPreset[] = [
  { id: '16-9', label: '16:9', width: 1920, height: 1080 },
  { id: '4-3', label: '4:3', width: 1600, height: 1200 },
  { id: '1-1', label: '1:1', width: 1600, height: 1600 },
  { id: '3-4', label: '3:4', width: 1500, height: 2000 },
  { id: '4-5', label: '4:5', width: 1440, height: 1800 },
  { id: '9-16', label: '9:16', width: 1080, height: 1920 },
  { id: 'og', label: 'OG', width: 1200, height: 630 },
];

const COLOR_PRESETS: readonly { id: string; label: string; bg: string; fg: string; transparent?: boolean }[] = [
  { id: 'longread', label: 'Лонгрид', bg: '#f3f3f3', fg: '#000000' },
  { id: 'white', label: 'Белый', bg: '#ffffff', fg: '#111111' },
  { id: 'dark', label: 'Тёмный', bg: '#141414', fg: '#f3f3f3' },
  { id: 'black', label: 'Чёрный', bg: '#000000', fg: '#ffffff' },
  { id: 'transparent', label: 'Прозр.', bg: '#f3f3f3', fg: '#000000', transparent: true },
];

type WrapMode = 'manual' | 'auto';
type AlignX = 'justify' | 'center' | 'left';
type AlignY = 'top' | 'center' | 'bottom';

interface LetterState {
  cut: FontCutSpec;
  locked: boolean;
}

interface ParsedToken {
  type: 'letter' | 'space';
  char: string;
  letterIndex?: number;
}

interface MeasuredSlot {
  letterIndex: number;
  char: string;
  x: number;
  y: number;
  lineHeight: number;
  baseFontSize: number;
}

const DEFAULT_TEXT = 'Save as\nfont';
const SWAP_DISTANCE_PX = 140;

function getCutBadgeParts(cut: FontCutSpec): { primary: string; secondary?: string } {
  if (cut.familyGroup === 'History xsTRIAL') {
    const layers = cut.label.replace(/^History\s+/i, '').replace(/\+/g, ' + ');
    return { primary: 'History', secondary: layers };
  }
  if (cut.familyGroup === 'LTR Beowolf') {
    return { primary: 'Beowolf', secondary: cut.label.replace(/^LTR Beowolf\s+/i, '') };
  }
  if (cut.familyGroup === 'Occlusion Grotesque') {
    return { primary: 'Occlusion Grotesque', secondary: cut.label.replace(/^Occlusion\s+/i, '') };
  }
  if (cut.familyGroup === 'Exposure Trial') return { primary: 'Exposure' };
  if (cut.familyGroup === 'Exposure Italic Trial') return { primary: 'Exposure', secondary: 'Italic' };
  if (cut.familyGroup === 'PingPong') return { primary: 'Ping Pong' };
  if (cut.familyGroup === 'kaik Berlin') return { primary: 'Berlin' };
  if (cut.familyGroup.startsWith('Segmentor ')) {
    return { primary: `PlainText Segmentor ${cut.familyGroup.replace(/^Segmentor\s+/, '')}` };
  }
  return { primary: cut.familyGroup };
}

function wrapLines(rawText: string, mode: WrapMode, maxChars: number): string[] {
  const paragraphs = rawText.replace(/\r\n/g, '\n').split('\n');
  if (mode === 'manual') {
    return paragraphs.length > 0 ? paragraphs : [''];
  }

  const limit = Math.max(4, maxChars);
  const result: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      result.push('');
      continue;
    }

    const words = trimmed.split(/\s+/);
    let current = '';

    for (const word of words) {
      if (!current) {
        if (word.length <= limit) {
          current = word;
        } else {
          for (let i = 0; i < word.length; i += limit) {
            const chunk = word.slice(i, i + limit);
            if (i + limit < word.length) {
              result.push(chunk);
            } else {
              current = chunk;
            }
          }
        }
      } else if (current.length + 1 + word.length <= limit) {
        current = `${current} ${word}`;
      } else {
        result.push(current);
        if (word.length <= limit) {
          current = word;
        } else {
          let rest = word;
          while (rest.length > limit) {
            result.push(rest.slice(0, limit));
            rest = rest.slice(limit);
          }
          current = rest;
        }
      }
    }

    if (current) result.push(current);
  }

  return result.length > 0 ? result : [''];
}

function stripNonLetters(text: string): string {
  return text.replace(/[\s\r\n]/g, '');
}

function createInitialLetters(): LetterState[] {
  return INITIAL_FIGMA_CUTS.map((cut) => ({ cut, locked: false }));
}

export function CoverStudio() {
  const [text, setText] = useState(DEFAULT_TEXT);
  const [wrapMode, setWrapMode] = useState<WrapMode>('manual');
  const [maxChars, setMaxChars] = useState(10);

  const [formatW, setFormatW] = useState(1920);
  const [formatH, setFormatH] = useState(1080);

  const [alignX, setAlignX] = useState<AlignX>('justify');
  const [alignY, setAlignY] = useState<AlignY>('center');
  const [sizePct, setSizePct] = useState(100);
  const [lineHeight, setLineHeight] = useState(0.96);
  const [paddingPct, setPaddingPct] = useState(7);
  const [trackingEm, setTrackingEm] = useState(0.02);

  const [isLive, setIsLive] = useState(true);
  const [axisX, setAxisX] = useState(0.5);
  const [axisY, setAxisY] = useState(0.5);

  const [bgColor, setBgColor] = useState('#f3f3f3');
  const [textColor, setTextColor] = useState('#000000');
  const [transparentBg, setTransparentBg] = useState(false);

  const [exportScale, setExportScale] = useState<1 | 2>(1);
  const [isExporting, setIsExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<'saved' | 'error' | null>(null);

  const [letters, setLetters] = useState<LetterState[]>(() => createInitialLetters());
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [fontsLoadedTick, setFontsLoadedTick] = useState(0);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 900, h: 506 });

  const canvasAreaRef = useRef<HTMLDivElement | null>(null);
  const artboardRef = useRef<HTMLDivElement | null>(null);
  const slotRefs = useRef<Map<number, HTMLSpanElement>>(new Map());
  const glyphRefs = useRef<Map<number, HTMLSpanElement>>(new Map());
  const badgeRef = useRef<HTMLDivElement | null>(null);
  const lastBadgePartsRef = useRef<{ primary: string; secondary?: string }>({ primary: '' });

  const lettersRef = useRef<LetterState[]>(letters);
  const isLiveRef = useRef(isLive);
  const pointerTargetRef = useRef({ nx: 0.5, ny: 0.5, active: false });
  const pointerSmoothRef = useRef({ nx: 0.5, ny: 0.5 });
  const lastPointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const travelAccRef = useRef(0);
  const lastAppliedFvsRef = useRef<Map<number, string>>(new Map());
  const layoutSnapshotRef = useRef<MeasuredSlot[]>([]);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    lettersRef.current = letters;
    lastAppliedFvsRef.current.clear();
  }, [letters]);

  useEffect(() => {
    isLiveRef.current = isLive;
  }, [isLive]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Parse wrapped lines & assign stable sequential letter indices
  const parsedLines = useMemo(() => {
    const rawLines = wrapLines(text, wrapMode, maxChars);
    let cursor = 0;
    return rawLines.map((line) => {
      const tokens: ParsedToken[] = [];
      const trimmedLine = line.replace(/\s+/g, ' ').trim();
      for (const ch of trimmedLine) {
        if (ch === ' ') {
          tokens.push({ type: 'space', char: ' ' });
        } else {
          tokens.push({ type: 'letter', char: ch, letterIndex: cursor });
          cursor += 1;
        }
      }
      return tokens;
    });
  }, [text, wrapMode, maxChars]);

  const totalLetters = useMemo(() => stripNonLetters(text).length, [text]);

  // Keep letters array length in sync with user text without disturbing existing cuts/locks
  useEffect(() => {
    setLetters((prev) => {
      if (prev.length === totalLetters) return prev;
      if (totalLetters < prev.length) {
        return prev.slice(0, totalLetters);
      }
      const next = [...prev];
      for (let i = prev.length; i < totalLetters; i += 1) {
        const avoidGroups = i > 0 ? [next[i - 1].cut.familyGroup] : [];
        next.push({
          cut: pickRandomCut({
            avoidGroups,
            onlyLoaded: !isHeroAllReady(),
          }),
          locked: false,
        });
      }
      return next;
    });
    setSelectedIndex((prev) => (prev !== null && prev >= totalLetters ? null : prev));
  }, [totalLetters]);

  // Warm up all 53 experimental title fonts (10 initial cuts first, then smallest-first)
  useEffect(() => {
    if (!('fonts' in document)) {
      markHeroInitialReady();
      markHeroAllReady();
      return;
    }
    let cancelled = false;

    const loadAll = async () => {
      await Promise.allSettled([
        document.fonts.load('400 16px "Nunito Variable"', 'Save as Font'),
        document.fonts.load('700 16px "Helvetica Rounded"', 'Save as Font'),
        ...INITIAL_HERO_FONT_FAMILIES.map((family) =>
          document.fonts.load(`100px "${family}"`, 'Save as font').then(() => {
            markTitleFontLoaded(family);
          }),
        ),
      ]);
      if (cancelled) return;
      markHeroInitialReady();
      setFontsLoadedTick((t) => t + 1);

      const batchSize = 6;
      for (let i = 0; i < REMAINING_HERO_FONT_FAMILIES.length; i += batchSize) {
        if (cancelled) return;
        const batch = REMAINING_HERO_FONT_FAMILIES.slice(i, i + batchSize);
        await Promise.allSettled(
          batch.map((family) =>
            document.fonts.load(`100px "${family}"`, 'Save as font').then(() => {
              markTitleFontLoaded(family);
            }),
          ),
        );
        if (!cancelled) setFontsLoadedTick((t) => t + 1);
      }

      if (!cancelled) {
        markHeroAllReady();
        setFontsLoadedTick((t) => t + 1);
      }
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep artboard scaled cleanly inside the available workspace area
  useEffect(() => {
    const area = canvasAreaRef.current;
    if (!area) return;

    const computeSize = () => {
      const pad = 48;
      const availW = Math.max(240, area.clientWidth - pad);
      const availH = Math.max(220, area.clientHeight - pad);
      const aspect = Math.max(0.2, Math.min(5, formatW / Math.max(1, formatH)));

      let w = availW;
      let h = w / aspect;
      if (h > availH) {
        h = availH;
        w = h * aspect;
      }
      setStageSize({ w: Math.round(w), h: Math.round(h) });
    };

    computeSize();
    const ro = new ResizeObserver(computeSize);
    ro.observe(area);
    return () => ro.disconnect();
  }, [formatW, formatH]);

  // Apply variable axis values directly to DOM nodes (zero React re-render overhead)
  const applyAxes = useCallback((nx: number, ny: number, force = false) => {
    const curLetters = lettersRef.current;
    for (let i = 0; i < curLetters.length; i += 1) {
      const el = glyphRefs.current.get(i);
      if (!el) continue;
      const cut = curLetters[i].cut;

      if (cut.axes && cut.axes.length > 0) {
        const fvs = computeVariationSettings(cut, nx, ny, i, false) ?? '';
        if (force || fvs !== lastAppliedFvsRef.current.get(i)) {
          el.style.fontVariationSettings = fvs;
          const wghtAxis = cut.axes.find((a) => a.tag === 'wght');
          if (wghtAxis) {
            const t = wghtAxis.driver === 'x' ? nx : ny;
            const wVal = Math.round(wghtAxis.min + (wghtAxis.max - wghtAxis.min) * t);
            el.style.fontWeight = String(wVal);
          }
          lastAppliedFvsRef.current.set(i, fvs);
        }
      } else if (force || lastAppliedFvsRef.current.get(i)) {
        el.style.fontVariationSettings = '';
        el.style.fontWeight = '';
        lastAppliedFvsRef.current.delete(i);
      }
    }
  }, []);

  // Re-sync manual axis sliders when frozen
  useEffect(() => {
    if (!isLive) {
      pointerTargetRef.current = { nx: axisX, ny: axisY, active: true };
      pointerSmoothRef.current = { nx: axisX, ny: axisY };
      applyAxes(axisX, axisY, true);
    }
  }, [isLive, axisX, axisY, applyAxes, letters]);

  // Compute balanced multi-line HeroTitle horizontal + vertical positions
  const layoutCover = useCallback(
    (animate: boolean) => {
      const board = artboardRef.current;
      if (!board) return;

      const boardW = board.clientWidth || stageSize.w;
      const boardH = board.clientHeight || stageSize.h;
      if (boardW <= 0 || boardH <= 0) return;

      const padX = boardW * (paddingPct / 100);
      const padY = boardH * (paddingPct / 100);
      const innerW = Math.max(40, boardW - padX * 2);
      const innerH = Math.max(40, boardH - padY * 2);

      const nonEmptyCounts = parsedLines.map((line) => line.filter((t) => t.type === 'letter').length);
      const maxLineChars = Math.max(1, ...parsedLines.map((line) => line.length));
      const lineCount = Math.max(1, parsedLines.length);

      // Fit both horizontally (by longest line) and vertically (by line count), then scale by user slider
      const widthFit = innerW / Math.max(1.8, maxLineChars * 0.62);
      const heightFit = innerH / (lineCount * lineHeight + 0.14);
      const baseFontSize = Math.max(14, Math.min(widthFit, heightFit) * (sizePct / 100));
      const slotLineH = baseFontSize * 0.96;
      const lineStep = baseFontSize * lineHeight;
      const totalBlockH = (lineCount - 1) * lineStep + slotLineH;

      let startY = padY + (innerH - totalBlockH) / 2;
      if (alignY === 'top') startY = padY;
      if (alignY === 'bottom') startY = padY + innerH - totalBlockH;

      board.style.setProperty('--cs-base-size', `${baseFontSize.toFixed(2)}px`);
      board.dataset.animateX = animate ? 'true' : 'false';

      const snapshot: MeasuredSlot[] = [];

      parsedLines.forEach((tokens, lineIdx) => {
        const letterTokens = tokens.filter((t) => t.type === 'letter');
        if (letterTokens.length === 0) return;

        const lineY = startY + lineIdx * lineStep;

        // Measure optical advance widths of every letter in this line
        const widths = letterTokens.map((t) => {
          const el = glyphRefs.current.get(t.letterIndex!);
          return el ? el.offsetWidth : baseFontSize * 0.5;
        });

        let spaceCount = 0;
        const spaceAfterIdx = new Set<number>();
        let seenLetters = 0;
        for (let i = 0; i < tokens.length; i += 1) {
          if (tokens[i].type === 'letter') {
            seenLetters += 1;
          } else if (seenLetters > 0 && seenLetters < letterTokens.length) {
            if (!spaceAfterIdx.has(seenLetters - 1)) {
              spaceAfterIdx.add(seenLetters - 1);
              spaceCount += 1;
            }
          }
        }

        const totalGlyphW = widths.reduce((acc, w) => acc + w, 0);
        const letterGapCount = Math.max(0, letterTokens.length - 1 - spaceCount);

        let xPositions: number[] = [];

        if (alignX === 'justify' && letterTokens.length > 1) {
          const remaining = innerW - totalGlyphW;
          const wordGapWeight = 3.6;
          const letterGapWeight = 0.35;
          const totalWeight = spaceCount * wordGapWeight + letterGapCount * letterGapWeight;

          let wordGap = 0;
          let letterGap = 0;
          if (totalWeight > 0) {
            if (remaining >= baseFontSize * 0.14) {
              const unit = remaining / totalWeight;
              wordGap = unit * wordGapWeight;
              letterGap = unit * letterGapWeight;
            } else if (spaceCount > 0) {
              wordGap = Math.max(remaining * 0.42, baseFontSize * 0.08);
              letterGap =
                letterGapCount > 0 ? (remaining - spaceCount * wordGap) / letterGapCount : 0;
            } else {
              letterGap = remaining / Math.max(1, letterGapCount);
            }
          }

          let cursorX = padX;
          for (let i = 0; i < letterTokens.length; i += 1) {
            const clampedX = Math.min(padX + Math.max(0, innerW - widths[i]), cursorX);
            xPositions.push(clampedX);
            if (i < letterTokens.length - 1) {
              cursorX += widths[i] + (spaceAfterIdx.has(i) ? wordGap : letterGap);
            }
          }
          // Pin last letter optically flush right
          xPositions[xPositions.length - 1] = padX + Math.max(0, innerW - widths[widths.length - 1]);
        } else {
          const letterGap = trackingEm * baseFontSize;
          const wordGap = Math.max(baseFontSize * 0.28, letterGap * 2.4);
          const lineW =
            totalGlyphW + spaceCount * wordGap + letterGapCount * letterGap;

          let startX = padX;
          if (alignX === 'center' || (alignX === 'justify' && nonEmptyCounts[lineIdx] === 1)) {
            startX = padX + (innerW - lineW) / 2;
          }

          let cursorX = startX;
          for (let i = 0; i < letterTokens.length; i += 1) {
            xPositions.push(cursorX);
            if (i < letterTokens.length - 1) {
              cursorX += widths[i] + (spaceAfterIdx.has(i) ? wordGap : letterGap);
            }
          }
        }

        letterTokens.forEach((tok, i) => {
          const idx = tok.letterIndex!;
          const x = Math.round(xPositions[i] * 100) / 100;
          const y = Math.round(lineY * 100) / 100;
          const slotEl = slotRefs.current.get(idx);
          if (slotEl) {
            slotEl.style.top = `${y}px`;
            slotEl.style.height = `${slotLineH.toFixed(2)}px`;
            slotEl.style.transform = `translate3d(${x}px, 0, 0)`;
          }
          snapshot.push({
            letterIndex: idx,
            char: tok.char,
            x,
            y,
            lineHeight: slotLineH,
            baseFontSize,
          });
        });
      });

      layoutSnapshotRef.current = snapshot;
    },
    [parsedLines, stageSize, paddingPct, sizePct, lineHeight, alignX, alignY, trackingEm],
  );

  const hasMountedLayoutRef = useRef(false);
  useLayoutEffect(() => {
    layoutCover(hasMountedLayoutRef.current);
    hasMountedLayoutRef.current = true;
  }, [letters, fontsLoadedTick, layoutCover]);

  // Swap one letter to a random cut (respects locks)
  const mutateSlot = useCallback((idx: number, ignoreLock = false) => {
    setLetters((prev) => {
      if (idx < 0 || idx >= prev.length) return prev;
      if (!ignoreLock && prev[idx].locked) return prev;
      const next = [...prev];
      const avoidGroups: string[] = [];
      if (idx > 0) avoidGroups.push(next[idx - 1].cut.familyGroup);
      if (idx < next.length - 1) avoidGroups.push(next[idx + 1].cut.familyGroup);
      next[idx] = {
        ...next[idx],
        cut: pickRandomCut({
          avoidIds: [next[idx].cut.id],
          avoidGroups,
          onlyLoaded: !isHeroAllReady(),
        }),
      };
      return next;
    });
  }, []);

  // Shuffle all unlocked letters
  const shuffleUnlocked = useCallback(() => {
    setLetters((prev) => {
      const next = [...prev];
      const onlyLoaded = !isHeroAllReady();
      for (let i = 0; i < next.length; i += 1) {
        if (next[i].locked) continue;
        const avoidGroups = i > 0 ? [next[i - 1].cut.familyGroup] : [];
        next[i] = {
          ...next[i],
          cut: pickRandomCut({
            avoidIds: [prev[i].cut.id],
            avoidGroups,
            onlyLoaded,
          }),
        };
      }
      return next;
    });
  }, []);

  const resetLocks = useCallback(() => {
    setLetters((prev) => prev.map((l) => (l.locked ? { ...l, locked: false } : l)));
  }, []);

  const setLetterFamily = useCallback((idx: number, familyGroup: string) => {
    setLetters((prev) => {
      if (idx < 0 || idx >= prev.length) return prev;
      const next = [...prev];
      const cut =
        familyGroup === 'History xsTRIAL'
          ? buildRandomHistoryCut()
          : (() => {
              const cuts = TITLE_FONT_GROUPS[familyGroup];
              return cuts[Math.floor(Math.random() * cuts.length)];
            })();
      next[idx] = { ...next[idx], cut };
      return next;
    });
  }, []);

  const toggleLetterLock = useCallback((idx: number) => {
    setLetters((prev) => {
      if (idx < 0 || idx >= prev.length) return prev;
      const next = [...prev];
      next[idx] = { ...next[idx], locked: !next[idx].locked };
      return next;
    });
  }, []);

  // Spacebar shortcut to shuffle when not typing inside a form input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      e.preventDefault();
      shuffleUnlocked();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shuffleUnlocked]);

  // Smooth 60fps pointer-driven variable axis driver & letter swap on artboard
  useEffect(() => {
    const board = artboardRef.current;
    if (!board) return;

    let rafId = 0;

    const tick = () => {
      rafId = 0;
      if (!isLiveRef.current) return;
      const target = pointerTargetRef.current;
      const smooth = pointerSmoothRef.current;
      if (!target.active) return;

      const dx = target.nx - smooth.nx;
      const dy = target.ny - smooth.ny;
      smooth.nx += dx * 0.22;
      smooth.ny += dy * 0.22;

      applyAxes(smooth.nx, smooth.ny);

      if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const positionBadge = (clientX: number, clientY: number) => {
      const badgeEl = badgeRef.current;
      if (!badgeEl) return;
      const bw = badgeEl.offsetWidth || 160;
      const bh = badgeEl.offsetHeight || 28;
      let bx = clientX + 14;
      if (bx + bw + 12 > window.innerWidth) bx = Math.max(12, clientX - bw - 14);
      let by = clientY + 18;
      if (by + bh + 12 > window.innerHeight) by = Math.max(12, clientY - bh - 12);
      badgeEl.style.transform = `translate3d(${Math.round(bx)}px, ${Math.round(by)}px, 0)`;
    };

    const onPointerMove = (e: PointerEvent) => {
      positionBadge(e.clientX, e.clientY);
      if (!isLiveRef.current) return;

      const rect = board.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      pointerTargetRef.current = { nx, ny, active: true };
      if (!rafId) rafId = window.requestAnimationFrame(tick);

      const last = lastPointerPosRef.current;
      lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
      if (!last) return;

      const dist = Math.hypot(e.clientX - last.x, e.clientY - last.y);
      travelAccRef.current += dist;

      if (travelAccRef.current >= SWAP_DISTANCE_PX) {
        travelAccRef.current %= SWAP_DISTANCE_PX;
        const count = lettersRef.current.length;
        if (count > 0) {
          const focusIdx = Math.min(count - 1, Math.max(0, Math.floor(nx * count)));
          const chosen = Math.random() < 0.6 ? focusIdx : Math.floor(Math.random() * count);
          mutateSlot(chosen);
        }
      }
    };

    const onPointerLeave = () => {
      setHoveredIndex(null);
      lastPointerPosRef.current = null;
      if (isLiveRef.current) {
        setAxisX(Math.round(pointerSmoothRef.current.nx * 100) / 100);
        setAxisY(Math.round(pointerSmoothRef.current.ny * 100) / 100);
      }
    };

    board.addEventListener('pointermove', onPointerMove, { passive: true });
    board.addEventListener('pointerleave', onPointerLeave);
    return () => {
      board.removeEventListener('pointermove', onPointerMove);
      board.removeEventListener('pointerleave', onPointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [applyAxes, mutateSlot]);

  const handleToggleFreeze = (live: boolean) => {
    if (!live && isLive) {
      setAxisX(Math.round(pointerSmoothRef.current.nx * 100) / 100);
      setAxisY(Math.round(pointerSmoothRef.current.ny * 100) / 100);
    }
    setIsLive(live);
  };

  const handleExport = async () => {
    if (isExporting) return;
    const board = artboardRef.current;
    if (!board) return;

    setIsExporting(true);
    setExportNotice(null);

    try {
      // Ensure exact up-to-date snapshot before exporting
      layoutCover(false);
      const scaleFactor = formatW / Math.max(1, board.clientWidth || stageSize.w);
      const activeNx = isLive ? pointerSmoothRef.current.nx : axisX;
      const activeNy = isLive ? pointerSmoothRef.current.ny : axisY;

      const glyphs: ExportGlyph[] = [];
      for (const m of layoutSnapshotRef.current) {
        const item = lettersRef.current[m.letterIndex];
        if (!item) continue;
        const cut = item.cut;
        const displayChar = normalizeCharForCut(cut, m.char);
        const charScale = cut.perCharScale?.[m.char] ?? 1;
        const combinedScale = cut.scale * charScale;
        const yOffsetEm = (cut.yOffsetEm ?? 0) + (cut.perCharYOffsetEm?.[m.char] ?? 0);
        const fvs = computeVariationSettings(cut, activeNx, activeNy, m.letterIndex, false);
        const wghtAxis = cut.axes?.find((a) => a.tag === 'wght');
        const fontWeight = wghtAxis
          ? Math.round(
              wghtAxis.min +
                (wghtAxis.max - wghtAxis.min) * (wghtAxis.driver === 'x' ? activeNx : activeNy),
            )
          : 400;

        glyphs.push({
          char: displayChar,
          cut,
          x: m.x * scaleFactor,
          y: m.y * scaleFactor,
          lineHeight: m.lineHeight * scaleFactor,
          baseFontSize: m.baseFontSize * scaleFactor,
          combinedScale,
          yOffsetEm,
          fontWeight,
          ...(fvs ? { fontVariationSettings: fvs } : {}),
        });
      }

      await exportCoverPng({
        width: formatW,
        height: formatH,
        scale: exportScale,
        backgroundColor: bgColor,
        transparentBg,
        textColor,
        glyphs,
      });

      setExportNotice('saved');
    } catch (err) {
      console.error('[CoverStudio] export failed:', err);
      setExportNotice('error');
    } finally {
      setIsExporting(false);
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = window.setTimeout(() => setExportNotice(null), 2600);
    }
  };

  const activeBadge =
    hoveredIndex !== null && letters[hoveredIndex]
      ? getCutBadgeParts(letters[hoveredIndex].cut)
      : lastBadgePartsRef.current;
  if (hoveredIndex !== null && letters[hoveredIndex]) {
    lastBadgePartsRef.current = activeBadge;
  }

  const selectedLetter = selectedIndex !== null ? letters[selectedIndex] : null;
  const selectedChar = useMemo(() => {
    if (selectedIndex === null) return '';
    return stripNonLetters(text)[selectedIndex] ?? '';
  }, [selectedIndex, text]);

  const lockedCount = useMemo(() => letters.filter((l) => l.locked).length, [letters]);

  const allLetterTokens = useMemo(
    () =>
      parsedLines.flatMap((line) => line.filter((t) => t.type === 'letter')),
    [parsedLines],
  );

  const outW = formatW * exportScale;
  const outH = formatH * exportScale;

  return (
    <div className="cs">
      <header className="cs__topbar">
        <div className="cs__brand">
          <a href="./" className="cs__back-link">
            ← Save as Font
          </a>
          <span className="cs__sep" aria-hidden="true">/</span>
          <h1 className="cs__title">Генератор обложек</h1>
        </div>
        <span className="cs__meta">
          {formatW} × {formatH} · 26 семейств · 53 начертания
        </span>
      </header>

      <div className="cs__body">
        {/* Live Preview Workspace */}
        <section className="cs__canvas-area" ref={canvasAreaRef} aria-label="Область предпросмотра обложки">
          <div
            ref={artboardRef}
            className={`cs__artboard${transparentBg ? ' is-transparent' : ''}`}
            style={{
              width: `${stageSize.w}px`,
              height: `${stageSize.h}px`,
              backgroundColor: transparentBg ? undefined : bgColor,
              color: textColor,
            }}
            data-animate-x="false"
            onClick={(e) => {
              if (e.target === artboardRef.current) {
                setSelectedIndex(null);
                shuffleUnlocked();
              }
            }}
          >
            {allLetterTokens.map((token) => {
              const idx = token.letterIndex!;
              const state = letters[idx];
              if (!state) return null;
              const cut = state.cut;
              const displayChar = normalizeCharForCut(cut, token.char);
              const charScale = cut.perCharScale?.[token.char] ?? 1;
              const combinedScale = cut.scale * charScale;
              const yOffset = (cut.yOffsetEm ?? 0) + (cut.perCharYOffsetEm?.[token.char] ?? 0);

              const activeNx = isLive ? pointerSmoothRef.current.nx : axisX;
              const activeNy = isLive ? pointerSmoothRef.current.ny : axisY;
              const fvs = computeVariationSettings(cut, activeNx, activeNy, idx, false);
              const wghtAxis = cut.axes?.find((a) => a.tag === 'wght');
              const initialWeight = wghtAxis
                ? Math.round(
                    wghtAxis.min +
                      (wghtAxis.max - wghtAxis.min) * (wghtAxis.driver === 'x' ? activeNx : activeNy),
                  )
                : 400;

              const glyphStyle: CSSProperties = {
                fontSize: `${combinedScale}em`,
                fontStyle: cut.fontStyle ?? 'normal',
                fontWeight: initialWeight,
                fontVariationSettings: fvs,
                transform: yOffset !== 0 ? `translateY(${yOffset}em)` : undefined,
              };

              const isLayered = cut.cssFamilies.length > 1;
              const isSelected = selectedIndex === idx;

              return (
                <span
                  key={`cs-slot-${idx}`}
                  ref={(node) => {
                    if (node) slotRefs.current.set(idx, node);
                    else slotRefs.current.delete(idx);
                  }}
                  className={`cs__slot${isSelected ? ' is-selected' : ''}${state.locked ? ' is-locked' : ''}`}
                  onPointerEnter={() => setHoveredIndex(idx)}
                  onPointerLeave={() => setHoveredIndex((prev) => (prev === idx ? null : prev))}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (selectedIndex === idx) {
                      mutateSlot(idx, true);
                    } else {
                      setSelectedIndex(idx);
                    }
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    mutateSlot(idx, true);
                  }}
                >
                  <span className="cs__cell-strut" />
                  <span
                    ref={(node) => {
                      if (node) glyphRefs.current.set(idx, node);
                      else glyphRefs.current.delete(idx);
                    }}
                    className="cs__glyph"
                    style={
                      isLayered
                        ? glyphStyle
                        : { ...glyphStyle, fontFamily: `"${cut.cssFamilies[0]}"` }
                    }
                  >
                    {isLayered ? (
                      <span className="cs__layers">
                        {cut.cssFamilies.map((family) => (
                          <span
                            key={family}
                            className="cs__layer"
                            style={{ fontFamily: `"${family}"` }}
                          >
                            {displayChar}
                          </span>
                        ))}
                      </span>
                    ) : (
                      displayChar
                    )}
                  </span>
                </span>
              );
            })}
          </div>

          <p className="cs__hint">
            Клик по пустому месту или <strong>Space</strong> — перемешать · клик по букве — выбрать · повторный клик — сменить шрифт
          </p>
        </section>

        {/* Controls Sidebar */}
        <aside className="cs__sidebar" aria-label="Настройки обложки">
          {/* 1. Text & Line Breaks */}
          <div className="cs__group">
            <div className="cs__group-head">
              <span className="cs__label">Текст</span>
              <div className="cs__pills">
                <button
                  type="button"
                  className={`cs__pill${wrapMode === 'manual' ? ' is-active' : ''}`}
                  onClick={() => setWrapMode('manual')}
                >
                  По Enter
                </button>
                <button
                  type="button"
                  className={`cs__pill${wrapMode === 'auto' ? ' is-active' : ''}`}
                  onClick={() => setWrapMode('auto')}
                >
                  Авто-перенос
                </button>
              </div>
            </div>

            <textarea
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Введите текст обложки…"
              spellCheck={false}
              className="cs__textarea"
            />

            {wrapMode === 'auto' && (
              <label className="cs__slider">
                <span className="cs__slider-head">
                  <span>Символов в строке</span>
                  <span className="cs__slider-val">{maxChars}</span>
                </span>
                <input
                  type="range"
                  min={5}
                  max={28}
                  step={1}
                  value={maxChars}
                  onChange={(e) => setMaxChars(Number(e.target.value))}
                  className="cs__range"
                  style={{ '--slider-pct': `${(((maxChars - 5) / 23) * 100).toFixed(2)}%` } as CSSProperties}
                />
              </label>
            )}
          </div>

          {/* 2. Format & Dimensions */}
          <div className="cs__group">
            <div className="cs__group-head">
              <span className="cs__label">Формат</span>
              <button
                type="button"
                className="cs__mini-btn"
                title="Поменять ширину и высоту"
                onClick={() => {
                  setFormatW(formatH);
                  setFormatH(formatW);
                }}
              >
                ⇄ Повернуть
              </button>
            </div>

            <div className="cs__preset-grid">
              {FORMAT_PRESETS.map((p) => {
                const active = formatW === p.width && formatH === p.height;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`cs__pill${active ? ' is-active' : ''}`}
                    onClick={() => {
                      setFormatW(p.width);
                      setFormatH(p.height);
                    }}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div className="cs__dims">
              <label className="cs__dim-field">
                <span>Ш</span>
                <input
                  type="number"
                  min={400}
                  max={4096}
                  step={10}
                  value={formatW}
                  onChange={(e) =>
                    setFormatW(Math.max(400, Math.min(4096, Number(e.target.value) || 1200)))
                  }
                />
              </label>
              <span className="cs__dim-x">×</span>
              <label className="cs__dim-field">
                <span>В</span>
                <input
                  type="number"
                  min={400}
                  max={4096}
                  step={10}
                  value={formatH}
                  onChange={(e) =>
                    setFormatH(Math.max(400, Math.min(4096, Number(e.target.value) || 1200)))
                  }
                />
              </label>
            </div>
          </div>

          {/* 3. Composition */}
          <div className="cs__group">
            <span className="cs__label">Композиция</span>

            <div className="cs__pills cs__pills--full">
              {(
                [
                  { id: 'justify', label: 'По ширине' },
                  { id: 'center', label: 'По центру' },
                  { id: 'left', label: 'Слева' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`cs__pill${alignX === opt.id ? ' is-active' : ''}`}
                  onClick={() => setAlignX(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="cs__pills cs__pills--full">
              {(
                [
                  { id: 'top', label: 'Сверху' },
                  { id: 'center', label: 'По центру' },
                  { id: 'bottom', label: 'Снизу' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`cs__pill${alignY === opt.id ? ' is-active' : ''}`}
                  onClick={() => setAlignY(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="cs__sliders-grid">
              <label className="cs__slider">
                <span className="cs__slider-head">
                  <span>Размер</span>
                  <span className="cs__slider-val">{sizePct}%</span>
                </span>
                <input
                  type="range"
                  min={40}
                  max={160}
                  step={1}
                  value={sizePct}
                  onChange={(e) => setSizePct(Number(e.target.value))}
                  className="cs__range"
                  style={{ '--slider-pct': `${(((sizePct - 40) / 120) * 100).toFixed(2)}%` } as CSSProperties}
                />
              </label>

              <label className="cs__slider">
                <span className="cs__slider-head">
                  <span>Интерлиньяж</span>
                  <span className="cs__slider-val">{lineHeight.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={0.75}
                  max={1.6}
                  step={0.01}
                  value={lineHeight}
                  onChange={(e) => setLineHeight(Number(e.target.value))}
                  className="cs__range"
                  style={{ '--slider-pct': `${(((lineHeight - 0.75) / 0.85) * 100).toFixed(2)}%` } as CSSProperties}
                />
              </label>

              <label className="cs__slider">
                <span className="cs__slider-head">
                  <span>Поля</span>
                  <span className="cs__slider-val">{paddingPct}%</span>
                </span>
                <input
                  type="range"
                  min={2}
                  max={20}
                  step={0.5}
                  value={paddingPct}
                  onChange={(e) => setPaddingPct(Number(e.target.value))}
                  className="cs__range"
                  style={{ '--slider-pct': `${(((paddingPct - 2) / 18) * 100).toFixed(2)}%` } as CSSProperties}
                />
              </label>

              {alignX !== 'justify' && (
                <label className="cs__slider">
                  <span className="cs__slider-head">
                    <span>Трекинг</span>
                    <span className="cs__slider-val">
                      {Math.round(trackingEm * 100) > 0
                        ? `+${Math.round(trackingEm * 100)}`
                        : Math.round(trackingEm * 100)}
                    </span>
                  </span>
                  <input
                    type="range"
                    min={-0.08}
                    max={0.2}
                    step={0.005}
                    value={trackingEm}
                    onChange={(e) => setTrackingEm(Number(e.target.value))}
                    className="cs__range"
                    style={{ '--slider-pct': `${(((trackingEm + 0.08) / 0.28) * 100).toFixed(2)}%` } as CSSProperties}
                  />
                </label>
              )}
            </div>
          </div>

          {/* 4. Effect & Selected Letter */}
          <div className="cs__group">
            <div className="cs__group-head">
              <span className="cs__label">Эффект</span>
              <div className="cs__pills">
                <button
                  type="button"
                  className={`cs__pill${isLive ? ' is-active' : ''}`}
                  onClick={() => handleToggleFreeze(true)}
                >
                  Живой
                </button>
                <button
                  type="button"
                  className={`cs__pill${!isLive ? ' is-active' : ''}`}
                  onClick={() => handleToggleFreeze(false)}
                >
                  Заморозить
                </button>
              </div>
            </div>

            <div className="cs__actions-row">
              <button type="button" className="cs__btn cs__btn--soft" onClick={shuffleUnlocked}>
                Перемешать
              </button>
              {lockedCount > 0 && (
                <button type="button" className="cs__btn cs__btn--soft" onClick={resetLocks}>
                  Снять замки ({lockedCount})
                </button>
              )}
            </div>

            <div className="cs__sliders-grid">
              <label className="cs__slider">
                <span className="cs__slider-head">
                  <span>Ось X</span>
                  <span className="cs__slider-val">{Math.round(axisX * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={axisX}
                  onChange={(e) => {
                    if (isLive) setIsLive(false);
                    setAxisX(Number(e.target.value));
                  }}
                  className="cs__range"
                  style={{ '--slider-pct': `${(axisX * 100).toFixed(2)}%` } as CSSProperties}
                />
              </label>

              <label className="cs__slider">
                <span className="cs__slider-head">
                  <span>Ось Y</span>
                  <span className="cs__slider-val">{Math.round(axisY * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={axisY}
                  onChange={(e) => {
                    if (isLive) setIsLive(false);
                    setAxisY(Number(e.target.value));
                  }}
                  className="cs__range"
                  style={{ '--slider-pct': `${(axisY * 100).toFixed(2)}%` } as CSSProperties}
                />
              </label>
            </div>

            {selectedLetter && selectedIndex !== null && (
              <div className="cs__letter-card">
                <div className="cs__group-head">
                  <span className="cs__letter-title">
                    Буква «{selectedChar}»
                  </span>
                  <button
                    type="button"
                    className={`cs__pill${selectedLetter.locked ? ' is-active' : ''}`}
                    onClick={() => toggleLetterLock(selectedIndex)}
                  >
                    {selectedLetter.locked ? 'Закреплена' : 'Закрепить'}
                  </button>
                </div>

                <div className="cs__letter-controls">
                  <select
                    value={selectedLetter.cut.familyGroup}
                    onChange={(e) => setLetterFamily(selectedIndex, e.target.value)}
                    className="cs__select"
                    aria-label="Семейство шрифта для выбранной буквы"
                  >
                    {ALL_FAMILY_GROUP_NAMES.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="cs__mini-btn"
                    onClick={() => mutateSlot(selectedIndex, true)}
                  >
                    Случайный
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 5. Colors & Background */}
          <div className="cs__group">
            <span className="cs__label">Цвет и фон</span>
            <div className="cs__swatches">
              {COLOR_PRESETS.map((preset) => {
                const active = preset.transparent
                  ? transparentBg
                  : !transparentBg &&
                    bgColor.toLowerCase() === preset.bg &&
                    textColor.toLowerCase() === preset.fg;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`cs__pill${active ? ' is-active' : ''}`}
                    onClick={() => {
                      if (preset.transparent) {
                        setTransparentBg(true);
                      } else {
                        setTransparentBg(false);
                        setBgColor(preset.bg);
                        setTextColor(preset.fg);
                      }
                    }}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="cs__color-pickers">
              <label className="cs__color-field">
                <span>Фон</span>
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => {
                    setTransparentBg(false);
                    setBgColor(e.target.value);
                  }}
                />
              </label>
              <label className="cs__color-field">
                <span>Текст</span>
                <input
                  type="color"
                  value={textColor}
                  onChange={(e) => setTextColor(e.target.value)}
                />
              </label>
            </div>
          </div>

          {/* 6. Export */}
          <div className="cs__group cs__group--export">
            <div className="cs__group-head">
              <span className="cs__label">Экспорт PNG</span>
              <div className="cs__pills">
                <button
                  type="button"
                  className={`cs__pill${exportScale === 1 ? ' is-active' : ''}`}
                  onClick={() => setExportScale(1)}
                >
                  1×
                </button>
                <button
                  type="button"
                  className={`cs__pill${exportScale === 2 ? ' is-active' : ''}`}
                  onClick={() => setExportScale(2)}
                >
                  2×
                </button>
              </div>
            </div>

            <button
              type="button"
              className="cs__btn cs__btn--primary"
              onClick={handleExport}
              disabled={isExporting || totalLetters === 0}
            >
              {isExporting
                ? 'Рендер PNG…'
                : exportNotice === 'saved'
                  ? 'PNG сохранён'
                  : exportNotice === 'error'
                    ? 'Ошибка экспорта'
                    : `Скачать PNG (${outW} × ${outH})`}
            </button>
          </div>
        </aside>
      </div>

      <div
        ref={badgeRef}
        className={`cs__cursor-badge${hoveredIndex !== null ? ' is-visible' : ''}`}
        aria-hidden="true"
      >
        <span className="cs__badge-family">{activeBadge.primary}</span>
        {activeBadge.secondary && (
          <span className="cs__badge-cut">{activeBadge.secondary}</span>
        )}
      </div>
    </div>
  );
}
