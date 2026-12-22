import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { useNearViewport } from '../hooks/useNearViewport';
import './SegmentorTester.css';

type TesterMode = 'pads' | 'sliders';

type DrumVoice =
  | 'kick'
  | 'snare'
  | 'clap'
  | 'hatClosed'
  | 'hatOpen'
  | 'tomLow'
  | 'tomMid'
  | 'rim'
  | 'perc';

interface SegmentorStyle {
  id: string;
  label: string;
  descRu: string;
  descEn: string;
  cssFamily: string;
}

interface SegmentorPad {
  index: number;
  axis: string;
  keyLabel: string;
  code: string;
  roleRu: string;
  roleEn: string;
  drumLabel: string;
  voice: DrumVoice;
}

const SEGMENTOR_STYLES: readonly SegmentorStyle[] = [
  { id: '01', label: '01', descRu: '01 · Базовый модульный', descEn: '01 · Modular base', cssFamily: "'Title-Segmentor01', sans-serif" },
  { id: '02', label: '02', descRu: '02 · Глитч-шипы', descEn: '02 · Glitch spikes', cssFamily: "'Title-Segmentor02', sans-serif" },
  { id: '03', label: '03', descRu: '03 · Овалы и точки', descEn: '03 · Ovals & dots', cssFamily: "'Title-Segmentor03', sans-serif" },
  { id: '04', label: '04', descRu: '04 · Скрипт-ротор', descEn: '04 · Rotor script', cssFamily: "'Title-Segmentor04', sans-serif" },
  { id: '05', label: '05', descRu: '05 · Трафарет', descEn: '05 · Stencil', cssFamily: "'Title-Segmentor05', sans-serif" },
];

const SEGMENTOR_PADS: readonly SegmentorPad[] = [
  { index: 0, axis: 'AAAA', keyLabel: 'Q', code: 'KeyQ', roleRu: 'Общие · Вес I', roleEn: 'Global · Weight I', drumLabel: 'Kick', voice: 'kick' },
  { index: 1, axis: 'BBBB', keyLabel: 'W', code: 'KeyW', roleRu: 'Общие · Наклон', roleEn: 'Global · Slant', drumLabel: 'Snare', voice: 'snare' },
  { index: 2, axis: 'CCCC', keyLabel: 'E', code: 'KeyE', roleRu: 'Общие · Вес II', roleEn: 'Global · Weight II', drumLabel: 'Clap', voice: 'clap' },
  { index: 3, axis: 'DDDD', keyLabel: 'A', code: 'KeyA', roleRu: 'Сегменты · Углы I', roleEn: 'Segments · Corners I', drumLabel: 'CHH', voice: 'hatClosed' },
  { index: 4, axis: 'EEEE', keyLabel: 'S', code: 'KeyS', roleRu: 'Сегменты · Прямые I', roleEn: 'Segments · Straights I', drumLabel: 'OHH', voice: 'hatOpen' },
  { index: 5, axis: 'FFFF', keyLabel: 'D', code: 'KeyD', roleRu: 'Сегменты · Диагонали I', roleEn: 'Segments · Diagonals I', drumLabel: 'Low Tom', voice: 'tomLow' },
  { index: 6, axis: 'GGGG', keyLabel: 'Z', code: 'KeyZ', roleRu: 'Сегменты · Углы II', roleEn: 'Segments · Corners II', drumLabel: 'Mid Tom', voice: 'tomMid' },
  { index: 7, axis: 'HHHH', keyLabel: 'X', code: 'KeyX', roleRu: 'Сегменты · Прямые II', roleEn: 'Segments · Straights II', drumLabel: 'Rim', voice: 'rim' },
  { index: 8, axis: 'IIII', keyLabel: 'C', code: 'KeyC', roleRu: 'Сегменты · Диагонали II', roleEn: 'Segments · Diagonals II', drumLabel: 'Perc', voice: 'perc' },
];

const DEFAULT_TEXT = 'SEGMENTOR';
const DEFAULT_STYLE_INDEX = 0;
const DEFAULT_SIZE = 92;
const SIZE_MIN = 48;
const SIZE_MAX = 160;
const DEFAULT_TRACKING = 0;
const TRACKING_MIN = -0.06;
const TRACKING_MAX = 0.14;
const ZERO_AXES = [0, 0, 0, 0, 0, 0, 0, 0, 0] as const;

// Supported glyph sets verified via opentype.js for TRIAL-PlainText-Segmentor-01VF..05VF
function isCharSupported(ch: string, styleIdx: number): boolean {
  if (ch >= 'A' && ch <= 'Z') return true;
  if (ch >= '0' && ch <= '9') {
    if (ch === '6' && (styleIdx === 0 || styleIdx === 4)) return false;
    return true;
  }
  if (ch === ' ' || ch === '\n' || ch === '.' || ch === '!' || ch === '?' || ch === ':') {
    return true;
  }
  if (ch === ',' && styleIdx !== 1 && styleIdx !== 4) return true;
  if (ch === '-' && styleIdx !== 2) return true;
  if (ch === ';' && styleIdx !== 4) return true;
  return false;
}

function sanitizeSegmentorText(raw: string, styleIdx: number): string {
  const upper = raw.toUpperCase();
  let out = '';
  for (let i = 0; i < upper.length; i += 1) {
    const ch = upper[i];
    if (isCharSupported(ch, styleIdx)) out += ch;
  }
  return out;
}

class DrumSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): { ctx: AudioContext; master: GainNode; noise: AudioBuffer } | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.002;
      comp.release.value = 0.14;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.72;
      comp.connect(gain);
      gain.connect(this.ctx.destination);
      this.masterGain = comp as unknown as GainNode;

      const len = Math.floor(this.ctx.sampleRate * 0.6);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (!this.masterGain || !this.noiseBuffer) return null;
    return { ctx: this.ctx, master: this.masterGain, noise: this.noiseBuffer };
  }

  trigger(voice: DrumVoice): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, master, noise } = audio;
    const now = ctx.currentTime;

    switch (voice) {
      case 'kick': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(148, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
        gain.gain.setValueAtTime(0.95, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(gain);
        gain.connect(master);
        osc.start(now);
        osc.stop(now + 0.3);

        const click = ctx.createOscillator();
        const clickGain = ctx.createGain();
        click.type = 'triangle';
        click.frequency.setValueAtTime(340, now);
        click.frequency.exponentialRampToValueAtTime(75, now + 0.025);
        clickGain.gain.setValueAtTime(0.45, now);
        clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        click.connect(clickGain);
        clickGain.connect(master);
        click.start(now);
        click.stop(now + 0.035);
        break;
      }

      case 'snare': {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1900, now);
        filter.Q.value = 0.85;
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.75, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        src.connect(filter);
        filter.connect(nGain);
        nGain.connect(master);
        src.start(now);
        src.stop(now + 0.19);

        const body = ctx.createOscillator();
        const bGain = ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(195, now);
        body.frequency.exponentialRampToValueAtTime(98, now + 0.09);
        bGain.gain.setValueAtTime(0.55, now);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        body.connect(bGain);
        bGain.connect(master);
        body.start(now);
        body.stop(now + 0.12);
        break;
      }

      case 'clap': {
        const bursts = [0, 0.011, 0.023];
        bursts.forEach((offset, idx) => {
          const src = ctx.createBufferSource();
          src.buffer = noise;
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1350, now + offset);
          filter.Q.value = 1.4;
          const gain = ctx.createGain();
          const dur = idx === bursts.length - 1 ? 0.18 : 0.025;
          gain.gain.setValueAtTime(0.55, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
          src.connect(filter);
          filter.connect(gain);
          gain.connect(master);
          src.start(now + offset);
          src.stop(now + offset + dur + 0.02);
        });
        break;
      }

      case 'hatClosed': {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(7200, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.42, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        src.connect(hp);
        hp.connect(gain);
        gain.connect(master);
        src.start(now);
        src.stop(now + 0.065);
        break;
      }

      case 'hatOpen': {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(5800, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        src.connect(hp);
        hp.connect(gain);
        gain.connect(master);
        src.start(now);
        src.stop(now + 0.26);
        break;
      }

      case 'tomLow': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(126, now);
        osc.frequency.exponentialRampToValueAtTime(62, now + 0.2);
        gain.gain.setValueAtTime(0.75, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain);
        gain.connect(master);
        osc.start(now);
        osc.stop(now + 0.26);
        break;
      }

      case 'tomMid': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(198, now);
        osc.frequency.exponentialRampToValueAtTime(102, now + 0.16);
        gain.gain.setValueAtTime(0.65, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(gain);
        gain.connect(master);
        osc.start(now);
        osc.stop(now + 0.22);
        break;
      }

      case 'rim': {
        const oscA = ctx.createOscillator();
        const oscB = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        oscA.type = 'triangle';
        oscB.type = 'square';
        oscA.frequency.setValueAtTime(440, now);
        oscB.frequency.setValueAtTime(925, now);
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1180, now);
        bp.Q.value = 2.2;
        gain.gain.setValueAtTime(0.55, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        oscA.connect(bp);
        oscB.connect(bp);
        bp.connect(gain);
        gain.connect(master);
        oscA.start(now);
        oscB.start(now);
        oscA.stop(now + 0.055);
        oscB.stop(now + 0.055);
        break;
      }

      case 'perc': {
        const carrier = ctx.createOscillator();
        const mod = ctx.createOscillator();
        const modGain = ctx.createGain();
        const bp = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        carrier.type = 'square';
        carrier.frequency.setValueAtTime(340, now);
        carrier.frequency.exponentialRampToValueAtTime(240, now + 0.12);

        mod.type = 'sine';
        mod.frequency.setValueAtTime(518, now);
        modGain.gain.setValueAtTime(220, now);
        modGain.gain.exponentialRampToValueAtTime(12, now + 0.1);

        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1400, now);
        bp.Q.value = 1.6;

        gain.gain.setValueAtTime(0.42, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

        mod.connect(modGain);
        modGain.connect(carrier.frequency);
        carrier.connect(bp);
        bp.connect(gain);
        gain.connect(master);

        mod.start(now);
        carrier.start(now);
        mod.stop(now + 0.16);
        carrier.stop(now + 0.16);
        break;
      }
    }
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuffer = null;
    }
  }
}

export function SegmentorTester() {
  const { t } = useLanguage();
  const [isDark, setIsDark] = useState(true);
  const [mode, setMode] = useState<TesterMode>('pads');
  const [styleIndex, setStyleIndex] = useState(DEFAULT_STYLE_INDEX);
  const [text, setText] = useState(DEFAULT_TEXT);
  const [caretPos, setCaretPos] = useState(DEFAULT_TEXT.length);
  const [hasSelection, setHasSelection] = useState(false);
  const [isTyping, setIsTyping] = useState(false);

  const [padValues, setPadValues] = useState<number[]>([...ZERO_AXES]);
  const [sliderValues, setSliderValues] = useState<number[]>([...ZERO_AXES]);
  const [fontSize, setFontSize] = useState(DEFAULT_SIZE);
  const [tracking, setTracking] = useState(DEFAULT_TRACKING);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const synthRef = useRef<DrumSynth | null>(null);

  const padValuesRef = useRef<number[]>([...ZERO_AXES]);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const isVisibleRef = useRef<boolean>(false);
  const modeRef = useRef<TesterMode>(mode);
  modeRef.current = mode;

  const sizeId = useId();
  const trackingId = useId();
  const sliderIds = [
    useId(),
    useId(),
    useId(),
    useId(),
    useId(),
    useId(),
    useId(),
    useId(),
    useId(),
  ];

  const stopDecayLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stepDecay = useCallback(
    (now: number) => {
      if (!isVisibleRef.current || modeRef.current !== 'pads') {
        rafRef.current = null;
        return;
      }

      const prev = lastFrameTimeRef.current || now;
      const dt = Math.min(64, Math.max(1, now - prev));
      lastFrameTimeRef.current = now;

      // Exponential decay (~650ms total tail from 1000 down to 0)
      const factor = Math.exp(-dt / 155);
      const next = padValuesRef.current.slice();
      let anyActive = false;

      for (let i = 0; i < 9; i += 1) {
        const v = next[i] * factor;
        if (v < 4) {
          next[i] = 0;
        } else {
          next[i] = Math.round(v);
          anyActive = true;
        }
      }

      padValuesRef.current = next;
      setPadValues(next);

      if (anyActive) {
        rafRef.current = requestAnimationFrame(stepDecay);
      } else {
        rafRef.current = null;
      }
    },
    [],
  );

  const ensureDecayLoop = useCallback(() => {
    if (!isVisibleRef.current || modeRef.current !== 'pads') return;
    if (rafRef.current !== null) return;
    lastFrameTimeRef.current = performance.now();
    rafRef.current = requestAnimationFrame(stepDecay);
  }, [stepDecay]);

  const hitPad = useCallback(
    (padIndex: number) => {
      const pad = SEGMENTOR_PADS[padIndex];
      if (!pad) return;

      if (!synthRef.current) {
        synthRef.current = new DrumSynth();
      }
      synthRef.current.trigger(pad.voice);

      if (modeRef.current !== 'pads') {
        modeRef.current = 'pads';
        setMode('pads');
      }

      const next = padValuesRef.current.slice();
      next[padIndex] = 1000;
      padValuesRef.current = next;
      setPadValues(next);
      ensureDecayLoop();
    },
    [ensureDecayLoop],
  );

  // Viewport gating via IntersectionObserver: stops rAF cleanly when off-screen
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (typeof IntersectionObserver === 'undefined') {
      isVisibleRef.current = true;
      return;
    }

    const io = new IntersectionObserver(
      ([entry]) => {
        const visible = Boolean(entry?.isIntersecting);
        isVisibleRef.current = visible;
        if (!visible) {
          stopDecayLoop();
          if (padValuesRef.current.some((v) => v > 0)) {
            const zeroed = [...ZERO_AXES];
            padValuesRef.current = zeroed;
            setPadValues(zeroed);
          }
        }
      },
      { threshold: 0.05 },
    );

    io.observe(root);
    return () => {
      io.disconnect();
    };
  }, [stopDecayLoop]);

  // Global keyboard shortcuts Q W E / A S D / Z X C (only when visible and no input/textarea is focused)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isVisibleRef.current) return;
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;

      const active = document.activeElement;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          (active as HTMLElement).isContentEditable)
      ) {
        return;
      }

      const pad = SEGMENTOR_PADS.find((p) => p.code === e.code);
      if (!pad) return;

      e.preventDefault();
      hitPad(pad.index);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hitPad]);

  useEffect(() => {
    return () => {
      stopDecayLoop();
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
      synthRef.current?.dispose();
      synthRef.current = null;
    };
  }, [stopDecayLoop]);

  const bumpTypingSolid = useCallback(() => {
    setIsTyping(true);
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      setIsTyping(false);
      typingTimerRef.current = null;
    }, 480);
  }, []);

  const syncCaret = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? start;
    setCaretPos(start);
    setHasSelection(start !== end);
  }, [text.length]);

  const handleStyleSelect = (nextIdx: number) => {
    setStyleIndex(nextIdx);
    const sanitized = sanitizeSegmentorText(text, nextIdx);
    if (sanitized !== text) {
      setText(sanitized);
      setCaretPos((pos) => Math.min(pos, sanitized.length));
    }
  };

  const handleModeSwitch = (nextMode: TesterMode) => {
    if (nextMode === mode) return;
    if (nextMode === 'sliders') {
      stopDecayLoop();
      // Preserve current momentary values if decaying, otherwise keep existing slider values
      if (padValuesRef.current.some((v) => v > 0)) {
        setSliderValues([...padValuesRef.current]);
      }
      const zeroed = [...ZERO_AXES];
      padValuesRef.current = zeroed;
      setPadValues(zeroed);
    }
    setMode(nextMode);
  };

  const handleSliderChange = (index: number, value: number) => {
    setSliderValues((prev) => {
      const next = prev.slice();
      next[index] = value;
      return next;
    });
  };

  const handleReset = () => {
    stopDecayLoop();
    const zeroed = [...ZERO_AXES];
    padValuesRef.current = zeroed;
    setPadValues(zeroed);
    setSliderValues(zeroed);
    setStyleIndex(DEFAULT_STYLE_INDEX);
    setText(DEFAULT_TEXT);
    setCaretPos(DEFAULT_TEXT.length);
    setHasSelection(false);
    setFontSize(DEFAULT_SIZE);
    setTracking(DEFAULT_TRACKING);
  };

  const activeStyle = SEGMENTOR_STYLES[styleIndex] ?? SEGMENTOR_STYLES[DEFAULT_STYLE_INDEX];
  const activeAxes = mode === 'pads' ? padValues : sliderValues;

  const fontEnabled = useNearViewport(rootRef, {
    rootMargin: '900px 0px 900px 0px',
    waitForHero: 'initial',
    once: true,
    unlockOnHeroAll: true,
  });

  const fontVariationSettings = SEGMENTOR_PADS.map(
    (pad, idx) => `"${pad.axis}" ${activeAxes[idx] ?? 0}`,
  ).join(', ');

  const specimenStyle: CSSProperties = {
    fontFamily: fontEnabled ? activeStyle.cssFamily : 'var(--font-body)',
    fontSize: `${fontSize}px`,
    letterSpacing: `${tracking}em`,
    fontVariationSettings,
  };

  const clampedCaret = Math.max(0, Math.min(caretPos, text.length));
  const beforeCaret = text.slice(0, clampedCaret);
  const afterCaret = text.slice(clampedCaret);

  const sizePct = `${(((fontSize - SIZE_MIN) / (SIZE_MAX - SIZE_MIN)) * 100).toFixed(2)}%`;
  const trackingPct = `${(((tracking - TRACKING_MIN) / (TRACKING_MAX - TRACKING_MIN)) * 100).toFixed(2)}%`;
  const displayTracking = Math.round(tracking * 100);

  return (
    <div
      ref={rootRef}
      className={`sg${isDark ? ' is-dark' : ''}`}
      aria-label={t(
        'Интерактивный драм-пэд и тестер шрифта Segmentor',
        'Interactive Segmentor drum pad and type tester',
      )}
    >
      {/* Top Bar — trial fonts, strictly NO download button */}
      <div className="sg__top">
        <div className="sg__identity">
          <span className="sg__name">Segmentor</span>
          <span className="sg__author">{t('Мэлин Нямцу', 'Mălin Neamțu')}</span>
        </div>

        <div className="sg__actions">
          <span className="sg__hint-pill">
            {t('Клавиши Q W E · A S D · Z X C', 'Keys Q W E · A S D · Z X C')}
          </span>

          <button
            type="button"
            className="sg__theme-btn"
            onClick={() => setIsDark((prev) => !prev)}
            aria-label={
              isDark
                ? t('Светлая тема тестера', 'Switch tester to light theme')
                : t('Тёмная тема тестера', 'Switch tester to dark theme')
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

      {/* Mode Switcher (Drum pad / Sliders) & Styles 01–05 */}
      <div className="sg__toolbar">
        <div
          className="sg__pill-group"
          role="tablist"
          aria-label={t('Режим управления осями', 'Axis control mode')}
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'pads'}
            className={`sg__pill-tab${mode === 'pads' ? ' is-active' : ''}`}
            onClick={() => handleModeSwitch('pads')}
          >
            {t('Драм-пэд', 'Drum pad')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'sliders'}
            className={`sg__pill-tab${mode === 'sliders' ? ' is-active' : ''}`}
            onClick={() => handleModeSwitch('sliders')}
          >
            {t('Ползунки', 'Sliders')}
          </button>
        </div>

        <div className="sg__styles-wrap">
          <span className="sg__style-desc">{t(activeStyle.descRu, activeStyle.descEn)}</span>
          <div
            className="sg__pill-group"
            role="tablist"
            aria-label={t('Начертание Segmentor 01–05', 'Segmentor style 01–05')}
          >
            {SEGMENTOR_STYLES.map((st, idx) => {
              const active = idx === styleIndex;
              const styleDesc = t(st.descRu, st.descEn);
              return (
                <button
                  key={st.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={styleDesc}
                  className={`sg__pill-tab${active ? ' is-active' : ''}`}
                  onClick={() => handleStyleSelect(idx)}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Editable Variable Font Stage */}
      <div className="sg__stage" onClick={() => textareaRef.current?.focus()}>
        <div className="sg__stage-grid" style={specimenStyle}>
          <div className="sg__mirror" aria-hidden="true">
            <span>{beforeCaret}</span>
            {!hasSelection && (
              <span className={`sg__caret${isTyping ? ' is-solid' : ''}`} />
            )}
            <span>{afterCaret}&#8203;</span>
          </div>

          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(e) => {
              const clean = sanitizeSegmentorText(e.target.value, styleIndex);
              setText(clean);
              const pos = Math.min(e.target.selectionStart ?? clean.length, clean.length);
              setCaretPos(pos);
              setHasSelection(false);
              bumpTypingSolid();
            }}
            onSelect={syncCaret}
            onKeyUp={syncCaret}
            onClick={syncCaret}
            onFocus={syncCaret}
            onBlur={() => {
              setHasSelection(false);
              setCaretPos(text.length);
            }}
            placeholder="SEGMENTOR"
            spellCheck={false}
            aria-label={t(
              'Поле ввода для тестирования шрифта Segmentor',
              'Text input for testing the Segmentor typeface',
            )}
            className="sg__input"
          />
        </div>
      </div>

      {/* 9 Virtual Drum Pads OR 9 Manual Axis Sliders */}
      {mode === 'pads' ? (
        <div
          className="sg__pads"
          role="group"
          aria-label={t(
            'Девять виртуальных драм-пэдов AAAA–IIII',
            'Nine virtual drum pads AAAA–IIII',
          )}
        >
          {SEGMENTOR_PADS.map((pad) => {
            const val = padValues[pad.index] ?? 0;
            const ratio = Math.max(0, Math.min(1, val / 1000));
            const triggered = val > 25;
            const roleLabel = t(pad.roleRu, pad.roleEn);
            return (
              <button
                key={pad.axis}
                type="button"
                className={`sg__pad${triggered ? ' is-triggered' : ''}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  hitPad(pad.index);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    hitPad(pad.index);
                  }
                }}
                aria-label={t(
                  `Пэд ${pad.axis} (${pad.keyLabel}): ${roleLabel}`,
                  `Pad ${pad.axis} (${pad.keyLabel}): ${roleLabel}`,
                )}
              >
                <span
                  className="sg__pad-fill"
                  style={{ opacity: ratio * 0.14 }}
                  aria-hidden="true"
                />

                <div className="sg__pad-head">
                  <span className="sg__pad-axis">{pad.axis}</span>
                  <span className="sg__pad-key">{pad.keyLabel}</span>
                </div>

                <div className="sg__pad-meta">
                  <span className="sg__pad-role">
                    {roleLabel} · {pad.drumLabel}
                  </span>
                  <span className="sg__pad-val">{String(val).padStart(4, '0')}</span>
                </div>

                <div className="sg__pad-bar-track" aria-hidden="true">
                  <div
                    className="sg__pad-bar-fill"
                    style={{ transform: `scaleX(${ratio.toFixed(4)})` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div
          className="sg__sliders"
          role="group"
          aria-label={t(
            'Ручное управление девятью осями AAAA–IIII',
            'Manual control of the nine axes AAAA–IIII',
          )}
        >
          {SEGMENTOR_PADS.map((pad) => {
            const val = sliderValues[pad.index] ?? 0;
            const pct = `${((val / 1000) * 100).toFixed(2)}%`;
            const roleLabel = t(pad.roleRu, pad.roleEn);
            return (
              <div key={pad.axis} className="sg__slider-group">
                <label htmlFor={sliderIds[pad.index]} className="sg__slider-head">
                  <span>
                    {pad.axis} · {roleLabel}
                  </span>
                  <span className="sg__slider-val">{String(val).padStart(4, '0')}</span>
                </label>
                <input
                  id={sliderIds[pad.index]}
                  type="range"
                  min={0}
                  max={1000}
                  step={1}
                  value={val}
                  onChange={(e) => handleSliderChange(pad.index, Number(e.target.value))}
                  className="type-tester__range"
                  style={{ '--slider-pct': pct } as CSSProperties}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Footer — copyright + Size / Tracking / Reset */}
      <div className="sg__footer">
        <p className="type-tester__copyright">Segmentor © 2025 Mălin Neamțu</p>

        <div className="sg__controls">
          <div className="sg__slider-group">
            <label htmlFor={sizeId} className="sg__slider-head">
              <span>{t('Размер', 'Size')}</span>
              <span className="sg__slider-val">{Math.round(fontSize)}px</span>
            </label>
            <input
              id={sizeId}
              type="range"
              min={SIZE_MIN}
              max={SIZE_MAX}
              step={1}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="type-tester__range"
              style={{ '--slider-pct': sizePct } as CSSProperties}
            />
          </div>

          <div className="sg__slider-group">
            <label htmlFor={trackingId} className="sg__slider-head">
              <span>{t('Трекинг', 'Tracking')}</span>
              <span className="sg__slider-val">
                {displayTracking > 0 ? `+${displayTracking}` : displayTracking}
              </span>
            </label>
            <input
              id={trackingId}
              type="range"
              min={TRACKING_MIN}
              max={TRACKING_MAX}
              step={0.002}
              value={tracking}
              onChange={(e) => setTracking(Number(e.target.value))}
              className="type-tester__range"
              style={{ '--slider-pct': trackingPct } as CSSProperties}
            />
          </div>

          <button
            type="button"
            className="sg__reset-btn"
            onClick={handleReset}
            aria-label={t('Сбросить настройки Segmentor', 'Reset Segmentor settings')}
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
