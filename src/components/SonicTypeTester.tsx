import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react';
import * as opentype from 'opentype.js';
import { useLanguage } from '../i18n/LanguageContext';
import { useNearViewport } from '../hooks/useNearViewport';
import { useAudioReactive, type AudioSourceMode } from '../lib/useAudioReactive';
import './SonicTypeTester.css';

interface Vec2 {
  x: number;
  y: number;
}

interface Subpath {
  points: Vec2[];
  cumLengths: number[];
  totalLength: number;
  closed: boolean;
}

const DEFAULT_TEXT = 'SONIK';
const MAX_TEXT_LENGTH = 14;

const SCALE_MIN = 80;
const SCALE_MAX = 320;
const DEFAULT_SCALE = 160;

const WIDTH_MIN = 4;
const WIDTH_MAX = 56;
const DEFAULT_WIDTH = 20;

const DENSITY_MIN = 2;
const DENSITY_MAX = 24;
const DEFAULT_DENSITY = 4;

const STROKE_MIN = 0.3;
const STROKE_MAX = 3.0;
const DEFAULT_STROKE = 0.8;

const DEFAULT_POINTER_X = 0.42;

const AUDIO_MODES: Array<{ id: AudioSourceMode; labelRu: string; labelEn: string }> = [
  { id: 'manual', labelRu: 'Мышь', labelEn: 'Mouse' },
  { id: 'demo', labelRu: 'Музыка', labelEn: 'Music' },
];

function evalQuad(p0: Vec2, p1: Vec2, p2: Vec2, t: number): Vec2 {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
  };
}

function evalCubic(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y,
  };
}

function finalizeSubpath(points: Vec2[], closed: boolean): Subpath | null {
  if (points.length < 2) return null;
  const cumLengths: number[] = [0];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const seg = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    total += seg;
    cumLengths.push(total);
  }
  if (total < 1) return null;
  return { points, cumLengths, totalLength: total, closed };
}

/**
 * Splits an opentype.js Path strictly on M..Z boundaries into flattened subpaths
 * so outer/inner rings (e.g. O, A, R) and adjacent glyphs never bridge.
 */
function extractSubpaths(path: opentype.Path): Subpath[] {
  const subpaths: Subpath[] = [];
  let current: Vec2[] = [];
  let startPt: Vec2 = { x: 0, y: 0 };
  let cursor: Vec2 = { x: 0, y: 0 };

  for (const cmd of path.commands) {
    if (cmd.type === 'M') {
      if (current.length >= 2) {
        const isClosed = Math.hypot(cursor.x - startPt.x, cursor.y - startPt.y) < 1;
        const sp = finalizeSubpath(current, isClosed);
        if (sp) subpaths.push(sp);
      }
      startPt = { x: cmd.x, y: cmd.y };
      cursor = { x: cmd.x, y: cmd.y };
      current = [cursor];
    } else if (cmd.type === 'L') {
      const next = { x: cmd.x, y: cmd.y };
      if (Math.hypot(next.x - cursor.x, next.y - cursor.y) > 0.05) {
        current.push(next);
        cursor = next;
      }
    } else if (cmd.type === 'Q') {
      const p1 = { x: cmd.x1, y: cmd.y1 };
      const p2 = { x: cmd.x, y: cmd.y };
      const approxLen =
        Math.hypot(p1.x - cursor.x, p1.y - cursor.y) +
        Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const steps = Math.max(5, Math.min(22, Math.ceil(approxLen / 4)));
      for (let s = 1; s <= steps; s += 1) {
        current.push(evalQuad(cursor, p1, p2, s / steps));
      }
      cursor = p2;
    } else if (cmd.type === 'C') {
      const p1 = { x: cmd.x1, y: cmd.y1 };
      const p2 = { x: cmd.x2, y: cmd.y2 };
      const p3 = { x: cmd.x, y: cmd.y };
      const approxLen =
        Math.hypot(p1.x - cursor.x, p1.y - cursor.y) +
        Math.hypot(p2.x - p1.x, p2.y - p1.y) +
        Math.hypot(p3.x - p2.x, p3.y - p2.y);
      const steps = Math.max(6, Math.min(26, Math.ceil(approxLen / 4)));
      for (let s = 1; s <= steps; s += 1) {
        current.push(evalCubic(cursor, p1, p2, p3, s / steps));
      }
      cursor = p3;
    } else if (cmd.type === 'Z') {
      if (Math.hypot(startPt.x - cursor.x, startPt.y - cursor.y) > 0.25) {
        current.push({ x: startPt.x, y: startPt.y });
      }
      const sp = finalizeSubpath(current, true);
      if (sp) subpaths.push(sp);
      current = [];
      cursor = { ...startPt };
    }
  }

  if (current.length >= 2) {
    const isClosed = Math.hypot(cursor.x - startPt.x, cursor.y - startPt.y) < 1;
    const sp = finalizeSubpath(current, isClosed);
    if (sp) subpaths.push(sp);
  }

  return subpaths;
}

/** Uniform arc-length resampling along a single flattened subpath. */
function resampleSubpath(sp: Subpath, sampleFactor: number): Vec2[] {
  const count = Math.max(4, Math.min(420, Math.round(sp.totalLength * sampleFactor)));
  const out: Vec2[] = [];
  const { points, cumLengths, totalLength, closed } = sp;
  const maxStep = closed ? count : Math.max(1, count - 1);

  let segIdx = 0;
  for (let i = 0; i < count; i += 1) {
    const targetDist = closed ? (i / count) * totalLength : (i / maxStep) * totalLength;
    while (segIdx < cumLengths.length - 2 && cumLengths[segIdx + 1] < targetDist) {
      segIdx += 1;
    }
    const d0 = cumLengths[segIdx];
    const d1 = cumLengths[segIdx + 1];
    const span = d1 - d0;
    const t = span > 1e-6 ? (targetDist - d0) / span : 0;
    const a = points[segIdx];
    const b = points[segIdx + 1];
    out.push({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    });
  }

  return out;
}

export function SonicTypeTester() {
  const { t } = useLanguage();
  const [isDark, setIsDark] = useState(true);
  const [text, setText] = useState(DEFAULT_TEXT);
  const [isStageFocused, setIsStageFocused] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [caretVisible, setCaretVisible] = useState(true);
  const [scale, setScale] = useState(DEFAULT_SCALE);
  const [ribbonWidth, setRibbonWidth] = useState(DEFAULT_WIDTH);
  const [density, setDensity] = useState(DEFAULT_DENSITY);
  const [strokeWidth, setStrokeWidth] = useState(DEFAULT_STROKE);
  const [pointerRatioX, setPointerRatioX] = useState(DEFAULT_POINTER_X);

  const [font, setFont] = useState<opentype.Font | null>(null);
  const [fontError, setFontError] = useState(false);
  const [isVisible, setIsVisible] = useState(true);

  const audio = useAudioReactive('/audio/omfg-hello.mp3');

  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const meterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioLevelRef = useRef(0);
  const pointerRatioRef = useRef(DEFAULT_POINTER_X);
  const canvasSizeRef = useRef<{ w: number; h: number }>({ w: 800, h: 360 });

  const scaleId = useId();
  const widthId = useId();
  const densityId = useId();
  const strokeId = useId();

  const isAudioLive = audio.mode === 'demo';
  const audioModeRef = useRef(audio.mode);
  audioModeRef.current = audio.mode;
  const stopAudio = audio.stop;
  audioLevelRef.current = audio.level;
  pointerRatioRef.current = pointerRatioX;

  const shouldLoad = useNearViewport(rootRef, {
    rootMargin: '900px 0px 900px 0px',
    waitForHero: 'initial',
    once: true,
  });

  // Load Nunito-Variable.ttf once via fetch + opentype.parse (opentype.load is a deprecated stub in 2.0.2)
  useEffect(() => {
    if (!shouldLoad) return;
    const controller = new AbortController();
    let cancelled = false;

    fetch('/fonts/Nunito-Variable.ttf', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        if (cancelled) return;
        const parsed = opentype.parse(buf);
        setFont(parsed);
        setFontError(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setFontError(true);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [shouldLoad]);

  // Viewport gating: pause audio & continuous rAF when scrolled off-screen
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        setIsVisible(visible);
        if (!visible && audioModeRef.current === 'demo') {
          stopAudio();
        }
      },
      { rootMargin: '120px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [stopAudio]);

  // Clean up typing blink timer on unmount
  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    };
  }, []);

  // Blink canvas caret cleanly while stage input is focused
  useEffect(() => {
    if (!isStageFocused || !isVisible) {
      setCaretVisible(true);
      return;
    }
    if (isTyping) {
      setCaretVisible(true);
      return;
    }
    const id = window.setInterval(() => {
      setCaretVisible((prev) => !prev);
    }, 530);
    return () => window.clearInterval(id);
  }, [isStageFocused, isTyping, isVisible]);

  // Cache flattened M..Z subpaths & bounding box per (font, text, scale) for 60fps audio playback
  const geometry = useMemo(() => {
    if (!font) return null;
    const displayText = text.toUpperCase();
    if (!displayText.trim()) {
      return { bbox: { x1: 0, y1: -scale * 0.72, x2: 0, y2: 0 }, subpaths: [] as Subpath[], isEmpty: true };
    }
    const path = font.getPath(displayText, 0, 0, scale);
    const bbox = path.getBoundingBox();
    const subpaths = extractSubpaths(path);
    return { bbox, subpaths, isEmpty: subpaths.length === 0 };
  }, [font, scale, text]);

  const drawSonicCanvas = useCallback(
    (sampleFactor: number) => {
      const canvas = canvasRef.current;
      if (!canvas || !geometry) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { w: cssW, h: cssH } = canvasSizeRef.current;
      if (cssW <= 0 || cssH <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const { bbox, subpaths, isEmpty } = geometry;
      const inkColor = isDark ? '#ffffff' : '#111111';

      if (isEmpty) {
        if (isStageFocused && caretVisible) {
          const caretH = Math.min(cssH * 0.34, Math.max(44, scale * 0.72));
          ctx.fillStyle = inkColor;
          ctx.fillRect(cssW / 2 - 1.5, cssH / 2 - caretH / 2, 3, caretH);
        }
        return;
      }

      const bboxW = Math.max(1, bbox.x2 - bbox.x1);
      const bboxH = Math.max(1, bbox.y2 - bbox.y1);
      const margin = Math.max(24, ribbonWidth + 16);
      const availW = Math.max(80, cssW - margin * 2 - (isStageFocused ? 18 : 0));
      const availH = Math.max(80, cssH - margin * 2);
      const fitScale = Math.min(1, availW / bboxW, availH / bboxH);

      const centerX = (bbox.x1 + bbox.x2) / 2;
      const centerY = (bbox.y1 + bbox.y2) / 2;

      ctx.save();
      ctx.translate(cssW / 2, cssH / 2);
      ctx.scale(fitScale, fitScale);
      ctx.translate(-centerX, -centerY);

      ctx.strokeStyle = inkColor;
      ctx.lineWidth = strokeWidth / Math.max(0.45, fitScale);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const safeDensity = Math.max(2, density);

      for (const sp of subpaths) {
        const resampled = resampleSubpath(sp, sampleFactor);
        const count = resampled.length;
        if (count < 2) continue;

        for (let d = 0; d <= ribbonWidth + 1e-4; d += safeDensity) {
          const offsetPts: Vec2[] = [];
          let lastNx = 0;
          let lastNy = 1;

          for (let i = 0; i < count; i += 1) {
            const p0 = resampled[i];
            const p1 = sp.closed
              ? resampled[(i + 1) % count]
              : i < count - 1
                ? resampled[i + 1]
                : resampled[i];
            const prev = !sp.closed && i === count - 1 ? resampled[i - 1] : p0;
            const dx = p1.x - prev.x;
            const dy = p1.y - prev.y;
            const len = Math.hypot(dx, dy);

            if (len > 1e-5) {
              // rotate(HALF_PI) in screen coords: (x, y) -> (-y, x)
              lastNx = -dy / len;
              lastNy = dx / len;
            }
            offsetPts.push({
              x: p0.x + lastNx * d,
              y: p0.y + lastNy * d,
            });
          }

          ctx.beginPath();
          if (sp.closed && offsetPts.length >= 3) {
            const last = offsetPts[offsetPts.length - 1];
            const first = offsetPts[0];
            ctx.moveTo((last.x + first.x) / 2, (last.y + first.y) / 2);
            for (let i = 0; i < offsetPts.length; i += 1) {
              const curr = offsetPts[i];
              const next = offsetPts[(i + 1) % offsetPts.length];
              ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) / 2, (curr.y + next.y) / 2);
            }
            ctx.closePath();
          } else {
            ctx.moveTo(offsetPts[0].x, offsetPts[0].y);
            if (offsetPts.length === 2) {
              ctx.lineTo(offsetPts[1].x, offsetPts[1].y);
            } else {
              for (let i = 1; i < offsetPts.length - 1; i += 1) {
                const curr = offsetPts[i];
                const next = offsetPts[i + 1];
                ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) / 2, (curr.y + next.y) / 2);
              }
              const tail = offsetPts[offsetPts.length - 1];
              ctx.lineTo(tail.x, tail.y);
            }
          }
          ctx.stroke();
        }
      }

      if (isStageFocused && caretVisible) {
        const caretW = Math.max(2.5, 3 / Math.max(0.35, fitScale));
        const caretX = bbox.x2 + Math.max(10, ribbonWidth * 0.4 + 6);
        const caretY = bbox.y1 - 4;
        const caretH = Math.max(24, bboxH + 8);
        ctx.fillStyle = inkColor;
        ctx.fillRect(caretX, caretY, caretW, caretH);
      }

      ctx.restore();
    },
    [caretVisible, density, geometry, isDark, isStageFocused, ribbonWidth, scale, strokeWidth],
  );

  // Measure canvas stage via ResizeObserver and trigger redraw
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const updateSize = () => {
      const rect = stage.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        canvasSizeRef.current = { w: rect.width, h: rect.height };
        const factor = isAudioLive
          ? Math.max(0.004, Math.min(0.22, 0.2 * Math.max(0.02, audioLevelRef.current)))
          : 0.2 * Math.pow(0.01, pointerRatioRef.current);
        drawSonicCanvas(factor);
      }
    };

    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateSize);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [drawSonicCanvas, isAudioLive]);

  // Redraw immediately on state changes in mouse mode
  useEffect(() => {
    if (isAudioLive) return;
    const factor = 0.2 * Math.pow(0.01, pointerRatioX);
    drawSonicCanvas(factor);
  }, [drawSonicCanvas, isAudioLive, pointerRatioX]);

  // Continuous rAF loop ONLY when visible AND playing in Music mode
  useEffect(() => {
    if (!isAudioLive || !isVisible || !font) return;
    let rafId = 0;
    const loop = () => {
      const factor = Math.max(0.004, Math.min(0.22, 0.2 * Math.max(0.02, audioLevelRef.current)));
      drawSonicCanvas(factor);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [drawSonicCanvas, font, isAudioLive, isVisible]);

  // Draw 16-bar frequency meter
  const meterPctVal = isAudioLive
    ? Math.round(Math.min(100, audio.level * 100))
    : Math.round((1 - pointerRatioX) * 100);

  useEffect(() => {
    const canvas = meterCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const barCount = 16;
    const gap = 2;
    const barW = (w - gap * (barCount - 1)) / barCount;
    ctx.fillStyle = isDark ? '#f2f2f2' : '#363636';

    for (let i = 0; i < barCount; i += 1) {
      const value = isAudioLive
        ? audio.bins[i] ?? 0
        : (meterPctVal / 100) * (0.28 + 0.42 * Math.abs(Math.sin(i * 0.62)));
      const barH = Math.max(2, value * h);
      const x = i * (barW + gap);
      const y = h - barH;
      ctx.globalAlpha = isAudioLive ? 0.35 + value * 0.65 : 0.25 + value * 0.45;
      ctx.fillRect(x, y, barW, barH);
    }
    ctx.globalAlpha = 1;
  }, [audio.bins, isAudioLive, meterPctVal, isDark]);

  const handleModeClick = (nextMode: AudioSourceMode) => {
    if (nextMode === 'manual') {
      audio.stop();
      return;
    }
    if (audio.mode === 'demo' || audio.isLoading) {
      audio.stop();
    } else {
      void audio.startDemo();
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (isAudioLive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setPointerRatioX(ratio);
  };

  const handleTextChange = (nextValue: string) => {
    const cleaned = nextValue.toUpperCase().slice(0, MAX_TEXT_LENGTH);
    setText(cleaned);
    setIsTyping(true);
    setCaretVisible(true);
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      setIsTyping(false);
      typingTimerRef.current = null;
    }, 480);
  };

  const handleExportPng = () => {
    const srcCanvas = canvasRef.current;
    if (!srcCanvas) return;

    // Composite onto solid card surface background so exported PNG is crisp & opaque
    const outCanvas = document.createElement('canvas');
    outCanvas.width = srcCanvas.width;
    outCanvas.height = srcCanvas.height;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return;

    outCtx.fillStyle = isDark ? '#1c1c1c' : '#f7f7f7';
    outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
    outCtx.drawImage(srcCanvas, 0, 0);

    const link = document.createElement('a');
    const slug = (text.trim() || DEFAULT_TEXT)
      .toLowerCase()
      .replace(/[^a-zа-я0-9]+/gi, '-')
      .replace(/^-|-$/g, '');
    link.download = `sonictype-${slug || 'wave'}-${Date.now()}.png`;
    link.href = outCanvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleReset = () => {
    audio.stop();
    setText(DEFAULT_TEXT);
    setScale(DEFAULT_SCALE);
    setRibbonWidth(DEFAULT_WIDTH);
    setDensity(DEFAULT_DENSITY);
    setStrokeWidth(DEFAULT_STROKE);
    setPointerRatioX(DEFAULT_POINTER_X);
  };

  const scalePct = `${(((scale - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100).toFixed(2)}%`;
  const widthPct = `${(((ribbonWidth - WIDTH_MIN) / (WIDTH_MAX - WIDTH_MIN)) * 100).toFixed(2)}%`;
  const densityPct = `${(((density - DENSITY_MIN) / (DENSITY_MAX - DENSITY_MIN)) * 100).toFixed(2)}%`;
  const strokePct = `${(((strokeWidth - STROKE_MIN) / (STROKE_MAX - STROKE_MIN)) * 100).toFixed(2)}%`;

  return (
    <div
      ref={rootRef}
      className={`st${isDark ? ' is-dark' : ''}`}
      aria-label={t(
        'Интерактивный генератор звуковых волн SONICTYPE',
        'Interactive SONICTYPE sound wave generator',
      )}
    >
      {/* Top Bar — PNG canvas export allowed; ZERO font download */}
      <div className="st__top">
        <div className="st__identity">
          <span className="st__name">SONICTYPE</span>
          <span className="st__author">{t('Джейк Ричардсон', 'Jake Richardson')}</span>
        </div>

        <div className="st__actions">
          <div
            className="st__meter-wrap"
            aria-label={t(
              `Плотность выборки ${meterPctVal}%`,
              `Sample density ${meterPctVal}%`,
            )}
          >
            <canvas
              ref={meterCanvasRef}
              width={64}
              height={18}
              className="st__meter-canvas"
              aria-hidden="true"
            />
            <span className="st__meter-val">{meterPctVal}%</span>
          </div>

          <button
            type="button"
            className="st__action-btn"
            onClick={handleExportPng}
            disabled={!font}
            title={t('Сохранить изображение как PNG', 'Save image as PNG')}
          >
            <span>PNG</span>
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path
                d="M7 2v7.25M7 9.25 4 6.25M7 9.25l3-3M2.5 11.75h9"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          <button
            type="button"
            className="st__theme-btn"
            onClick={() => setIsDark((prev) => !prev)}
            aria-label={
              isDark
                ? t('Светлая тема генератора', 'Switch generator to light theme')
                : t('Тёмная тема генератора', 'Switch generator to dark theme')
            }
            title={isDark ? t('Светлая тема', 'Light theme') : t('Тёмная тема', 'Dark theme')}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" />
              <path d="M8 1.75A6.25 6.25 0 0 1 8 14.25V1.75Z" fill="currentColor" />
            </svg>
          </button>
        </div>
      </div>

      {/* Toolbar: Mouse / Music mode (matches other audio-reactive tools) */}
      <div className="st__toolbar">
        <div
          className="st__pill-group"
          role="tablist"
          aria-label={t('Режим управления', 'Control mode')}
        >
          {AUDIO_MODES.map((m) => {
            const isDemoTab = m.id === 'demo';
            const loading = isDemoTab && audio.isLoading;
            const active = isDemoTab
              ? audio.mode === 'demo' || loading
              : audio.mode === 'manual' && !audio.isLoading;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-busy={loading || undefined}
                className={`st__pill-tab${active ? ' is-active' : ''}`}
                onClick={() => handleModeClick(m.id)}
              >
                {active && isDemoTab && !loading && (
                  <span className="st__live-dot" aria-hidden="true" />
                )}
                <span>{loading ? t('Загрузка…', 'Loading…') : t(m.labelRu, m.labelEn)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {audio.error && (
        <div className="st__error-pill" role="status">
          {audio.error}
        </div>
      )}

      {/* Interactive Canvas 2D Ribbon Stage — click to type directly inside */}
      <div
        ref={stageRef}
        className={`st__stage${isStageFocused ? ' is-focused' : ''}`}
        onPointerMove={handlePointerMove}
        onClick={() => inputRef.current?.focus({ preventScroll: true })}
      >
        <input
          ref={inputRef}
          type="text"
          value={text}
          maxLength={MAX_TEXT_LENGTH}
          onChange={(e) => handleTextChange(e.target.value)}
          onFocus={() => {
            setIsStageFocused(true);
            setCaretVisible(true);
          }}
          onBlur={() => setIsStageFocused(false)}
          aria-label={t(
            'Поле ввода для генератора SONICTYPE',
            'Text input for the SONICTYPE generator',
          )}
          className="st__hidden-input"
          spellCheck={false}
        />
        <canvas ref={canvasRef} className="st__canvas" />
        {(fontError || !font) && (
          <div className="st__overlay-msg">
            {fontError
              ? t('Не удалось загрузить контуры шрифта', 'Failed to load font outlines')
              : t('Загрузка генератора…', 'Loading generator…')}
          </div>
        )}
        {font && !fontError && !text.trim() && !isStageFocused && (
          <div className="st__overlay-msg">{t('Наберите текст…', 'Type something…')}</div>
        )}
        <span className="st__hint">
          {isAudioLive
            ? t(
                'Кликните, чтобы писать · волны реагируют на звук',
                'Click to type · waves react to sound',
              )
            : t(
                'Кликните, чтобы писать · водите курсором',
                'Click to type · move your cursor',
              )}
        </span>
      </div>

      {/* Footer — copyright + 4 parameter sliders + reset */}
      <div className="st__footer">
        <p className="type-tester__copyright">
          {t(
            'SONICTYPE © 2022 Jake Richardson (музыка: OMFG — Hello)',
            'SONICTYPE © 2022 Jake Richardson (music: OMFG — Hello)',
          )}
        </p>

        <div className="st__controls">
          <div className="st__slider-group">
            <label htmlFor={scaleId} className="st__slider-head">
              <span>{t('Масштаб', 'Scale')}</span>
              <span className="st__slider-val">{scale}</span>
            </label>
            <input
              id={scaleId}
              type="range"
              min={SCALE_MIN}
              max={SCALE_MAX}
              step={1}
              value={scale}
              onChange={(e) => setScale(Number(e.target.value))}
              className="type-tester__range"
              style={{ '--slider-pct': scalePct } as CSSProperties}
            />
          </div>

          <div className="st__slider-group">
            <label htmlFor={widthId} className="st__slider-head">
              <span>{t('Ширина', 'Width')}</span>
              <span className="st__slider-val">{ribbonWidth}</span>
            </label>
            <input
              id={widthId}
              type="range"
              min={WIDTH_MIN}
              max={WIDTH_MAX}
              step={1}
              value={ribbonWidth}
              onChange={(e) => setRibbonWidth(Number(e.target.value))}
              className="type-tester__range"
              style={{ '--slider-pct': widthPct } as CSSProperties}
            />
          </div>

          <div className="st__slider-group">
            <label htmlFor={densityId} className="st__slider-head">
              <span>{t('Плотность', 'Density')}</span>
              <span className="st__slider-val">{density}</span>
            </label>
            <input
              id={densityId}
              type="range"
              min={DENSITY_MIN}
              max={DENSITY_MAX}
              step={0.5}
              value={density}
              onChange={(e) => setDensity(Number(e.target.value))}
              className="type-tester__range"
              style={{ '--slider-pct': densityPct } as CSSProperties}
            />
          </div>

          <div className="st__slider-group">
            <label htmlFor={strokeId} className="st__slider-head">
              <span>{t('Штрих', 'Stroke')}</span>
              <span className="st__slider-val">{strokeWidth.toFixed(1)}</span>
            </label>
            <input
              id={strokeId}
              type="range"
              min={STROKE_MIN}
              max={STROKE_MAX}
              step={0.1}
              value={strokeWidth}
              onChange={(e) => setStrokeWidth(Number(e.target.value))}
              className="type-tester__range"
              style={{ '--slider-pct': strokePct } as CSSProperties}
            />
          </div>

          <button
            type="button"
            className="st__reset-btn"
            onClick={handleReset}
            aria-label={t('Сбросить настройки SONICTYPE', 'Reset SONICTYPE settings')}
            title={t('Сбросить', 'Reset')}
          >
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path
                d="M11.5 7A4.5 4.5 0 1 1 10 3.65M10 1.75v2.2H7.8"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
