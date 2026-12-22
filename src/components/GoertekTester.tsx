import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { useNearViewport } from '../hooks/useNearViewport';
import { useAudioReactive, type AudioSourceMode } from '../lib/useAudioReactive';
import {
  buildMorphTable,
  interpolateMorphPair,
  type GoertekGlyphSet,
  type GoertekWaveStyle,
  type GoertekWeightKey,
} from '../utils/goertekMorph';
import './GoertekTester.css';

const DEFAULT_TEXT = 'GOERTEK HERTZ';
const OSCI_MIN = 0;
const OSCI_MAX = 100;
const DEFAULT_OSCI = 100;
const SIZE_MIN = 48;
const SIZE_MAX = 150;
const DEFAULT_SIZE = 94;
const TRACKING_MIN = -0.04;
const TRACKING_MAX = 0.2;
const DEFAULT_TRACKING = 0.06;

const AUDIO_MODES: Array<{ id: AudioSourceMode; labelRu: string; labelEn: string }> = [
  { id: 'manual', labelRu: 'Ползунки', labelEn: 'Sliders' },
  { id: 'demo', labelRu: 'Музыка', labelEn: 'Music' },
];

const WEIGHT_OPTIONS: Array<{ id: GoertekWeightKey; label: string }> = [
  { id: 'light', label: 'Light' },
  { id: 'regular', label: 'Regular' },
  { id: 'bold', label: 'Bold' },
];

export function GoertekTester() {
  const { t } = useLanguage();
  const [glyphSet, setGlyphSet] = useState<GoertekGlyphSet | null>(null);
  const [loadError, setLoadError] = useState(false);

  const [isDark, setIsDark] = useState(true);
  const [weightKey, setWeightKey] = useState<GoertekWeightKey>('regular');
  const [waveStyle, setWaveStyle] = useState<GoertekWaveStyle>('hard');
  const [text, setText] = useState(DEFAULT_TEXT);
  const [caretPos, setCaretPos] = useState(DEFAULT_TEXT.length);
  const [isTyping, setIsTyping] = useState(false);

  const [manualOsci, setManualOsci] = useState(DEFAULT_OSCI);
  const [fontSize, setFontSize] = useState(DEFAULT_SIZE);
  const [tracking, setTracking] = useState(DEFAULT_TRACKING);

  const audio = useAudioReactive();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const meterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const shouldLoad = useNearViewport(rootRef, {
    rootMargin: '900px 0px 900px 0px',
    waitForHero: 'initial',
    once: true,
  });

  const osciId = useId();
  const sizeId = useId();
  const trackingId = useId();

  useEffect(() => {
    if (!shouldLoad) return;
    let cancelled = false;
    fetch('/media/goertek/glyphs.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<GoertekGlyphSet>;
      })
      .then((data) => {
        if (!cancelled) setGlyphSet(data);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [shouldLoad]);

  // Precompute contour-aligned morph pairs between real straight and Hard/Soft alternate masters
  const morphTable = useMemo(
    () => (glyphSet ? buildMorphTable(glyphSet) : null),
    [glyphSet],
  );

  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    };
  }, []);

  const isAudioLive = audio.mode === 'demo';
  const effectiveOsci = isAudioLive ? Math.round(Math.min(100, audio.level * 100)) : manualOsci;

  // Draw live 16-bar frequency meter canvas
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
    const color = isDark ? '#f2f2f2' : '#363636';
    ctx.fillStyle = color;

    for (let i = 0; i < barCount; i += 1) {
      const value = isAudioLive
        ? audio.bins[i] ?? 0
        : (effectiveOsci / 100) * (0.28 + 0.42 * Math.abs(Math.sin(i * 0.62)));
      const barH = Math.max(2, value * h);
      const x = i * (barW + gap);
      const y = h - barH;
      ctx.globalAlpha = isAudioLive ? 0.35 + value * 0.65 : 0.25 + value * 0.45;
      ctx.fillRect(x, y, barW, barH);
    }
    ctx.globalAlpha = 1;
  }, [audio.bins, isAudioLive, effectiveOsci, isDark]);

  const bumpTypingSolid = useCallback(() => {
    setIsTyping(true);
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      setIsTyping(false);
      typingTimerRef.current = null;
    }, 480);
  }, []);

  const syncCaret = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    setCaretPos(el.selectionStart ?? text.length);
  }, [text.length]);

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

  const handleReset = () => {
    audio.stop();
    setText(DEFAULT_TEXT);
    setCaretPos(DEFAULT_TEXT.length);
    setWeightKey('regular');
    setManualOsci(DEFAULT_OSCI);
    setFontSize(DEFAULT_SIZE);
    setTracking(DEFAULT_TRACKING);
    setWaveStyle('hard');
  };

  const scale = fontSize / 100;
  const clampedCaret = Math.max(0, Math.min(caretPos, text.length));
  const osci01 = effectiveOsci / 100;

  const renderChars = (segment: string, offset: number) => {
    if (!glyphSet || !morphTable) return null;
    const baseMap = glyphSet.weights[weightKey];
    const regularMap = glyphSet.weights.regular;
    const styleMorphs = morphTable[weightKey][waveStyle];

    return Array.from(segment).map((ch, idx) => {
      const charIdx = offset + idx;
      if (ch === ' ') {
        return (
          <span
            key={charIdx}
            className="gt__space"
            style={{ width: `${(fontSize * 0.34).toFixed(1)}px` }}
            aria-hidden="true"
          />
        );
      }

      const upper = ch.toUpperCase();
      const hasDirect = Boolean(baseMap[ch]);
      const glyph =
        baseMap[ch] ?? baseMap[upper] ?? regularMap[ch] ?? regularMap[upper];
      if (!glyph) return null;

      // Interpolate strictly between Kontrapunkt's real straight & Hard/Soft Alternate masters
      const morphPair = styleMorphs[hasDirect ? ch : upper];
      const d = morphPair ? interpolateMorphPair(morphPair, osci01) : glyph.d;

      return (
        <span
          key={charIdx}
          className="gt__glyph"
          style={{
            marginRight: `${(tracking * fontSize).toFixed(1)}px`,
          }}
        >
          <svg
            width={`${Math.max(2, glyph.w * scale).toFixed(1)}`}
            height={`${fontSize.toFixed(1)}`}
            viewBox={`0 0 ${Math.max(1, glyph.w)} 100`}
            className="gt__glyph-svg"
            aria-hidden="true"
          >
            <path d={d} fill="currentColor" />
          </svg>
        </span>
      );
    });
  };

  const osciPct = `${(((effectiveOsci - OSCI_MIN) / (OSCI_MAX - OSCI_MIN)) * 100).toFixed(2)}%`;
  const sizePct = `${(((fontSize - SIZE_MIN) / (SIZE_MAX - SIZE_MIN)) * 100).toFixed(2)}%`;
  const trackingPct = `${(((tracking - TRACKING_MIN) / (TRACKING_MAX - TRACKING_MIN)) * 100).toFixed(2)}%`;
  const displayTracking = Math.round(tracking * 100);

  return (
    <div
      ref={rootRef}
      className={`gt${isDark ? ' is-dark' : ''}`}
      aria-label={t(
        'Интерактивный звукочувствительный тайптестер Goertek',
        'Interactive sound-reactive Goertek type tester',
      )}
    >
      {/* Top Bar — no download button to respect copyright */}
      <div className="gt__top">
        <div className="gt__identity">
          <span className="gt__name">Goertek</span>
          <span className="gt__author">Kontrapunkt, Nippon Design Center</span>
        </div>

        <div className="gt__actions">
          <div
            className="gt__meter-wrap"
            aria-label={t(`Уровень звука ${effectiveOsci}%`, `Sound level ${effectiveOsci}%`)}
          >
            <canvas
              ref={meterCanvasRef}
              width={64}
              height={18}
              className="gt__meter-canvas"
              aria-hidden="true"
            />
            <span className="gt__meter-val">{effectiveOsci}%</span>
          </div>

          <button
            type="button"
            className="gt__theme-btn"
            onClick={() => setIsDark((prev) => !prev)}
            aria-label={
              isDark
                ? t('Светлая тема тайптестера', 'Switch type tester to light theme')
                : t('Тёмная тема тайптестера', 'Switch type tester to dark theme')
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

      {/* Audio Source (built-in only, no permissions) & Wave Style Bar */}
      <div className="gt__audio-bar">
        <div className="gt__pill-group" role="tablist" aria-label={t('Режим работы', 'Mode')}>
          {AUDIO_MODES.map((m) => {
            const isDemoTab = m.id === 'demo';
            const loading = isDemoTab && audio.isLoading;
            const active = isDemoTab ? audio.mode === 'demo' || loading : audio.mode === 'manual' && !audio.isLoading;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-busy={loading || undefined}
                className={`gt__pill-tab${active ? ' is-active' : ''}`}
                onClick={() => handleModeClick(m.id)}
              >
                {active && isDemoTab && !loading && (
                  <span className="gt__live-dot" aria-hidden="true" />
                )}
                <span>{loading ? t('Загрузка…', 'Loading…') : t(m.labelRu, m.labelEn)}</span>
              </button>
            );
          })}
        </div>

        <div className="gt__bar-controls">
          <div className="gt__pill-group" role="tablist" aria-label={t('Начертание', 'Weight')}>
            {WEIGHT_OPTIONS.map((opt) => {
              const active = weightKey === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`gt__pill-tab${active ? ' is-active' : ''}`}
                  onClick={() => setWeightKey(opt.id)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="gt__pill-group" role="tablist" aria-label={t('Характер волны', 'Wave style')}>
            {(
              [
                ['soft', 'Мягкая', 'Soft'],
                ['hard', 'Резкая', 'Hard'],
              ] as const
            ).map(([id, labelRu, labelEn]) => {
              const active = waveStyle === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`gt__pill-tab${active ? ' is-active' : ''}`}
                  onClick={() => setWaveStyle(id)}
                >
                  {t(labelRu, labelEn)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {audio.error && (
        <div className="gt__error-pill" role="status">
          {audio.error}
        </div>
      )}

      {/* Editable Vector Specimen Stage */}
      <div className="gt__stage" onClick={() => inputRef.current?.focus()}>
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setCaretPos(e.target.selectionStart ?? e.target.value.length);
            bumpTypingSolid();
          }}
          onSelect={syncCaret}
          onKeyUp={syncCaret}
          onFocus={syncCaret}
          onBlur={() => setCaretPos(text.length)}
          aria-label={t(
            'Поле ввода для тестирования шрифта Goertek',
            'Text input for testing the Goertek typeface',
          )}
          className="gt__hidden-input"
          spellCheck={false}
        />

        {loadError ? (
          <p className="gt__stage-status">
            {t('Не удалось загрузить векторные глифы Goertek', 'Failed to load Goertek vector glyphs')}
          </p>
        ) : !morphTable ? (
          <p className="gt__stage-status">{t('Загрузка глифов…', 'Loading glyphs…')}</p>
        ) : (
          <div className="gt__specimen" aria-live="off">
            {renderChars(text.slice(0, clampedCaret), 0)}
            <span
              className={`gt__caret${isTyping ? ' is-solid' : ''}`}
              style={{ height: `${(fontSize * 0.88).toFixed(1)}px` }}
              aria-hidden="true"
            />
            {renderChars(text.slice(clampedCaret), clampedCaret)}
          </div>
        )}
      </div>

      {/* Footer — copyright + Oscillation / Size / Tracking sliders */}
      <div className="gt__footer">
        <p className="type-tester__copyright">
          {t(
            'Goertek © 2018 Kontrapunkt, Nippon Design Center (музыка: OMFG — Hello)',
            'Goertek © 2018 Kontrapunkt, Nippon Design Center (music: OMFG — Hello)',
          )}
        </p>

        <div className="gt__controls">
          <div className="gt__slider-group">
            <label htmlFor={osciId} className="gt__slider-head">
              <span>{t('Осцилляция', 'Oscillation')}</span>
              <span className="gt__slider-val">{effectiveOsci}%</span>
            </label>
            <input
              id={osciId}
              type="range"
              min={OSCI_MIN}
              max={OSCI_MAX}
              step={1}
              value={effectiveOsci}
              onChange={(e) => {
                if (isAudioLive) audio.stop();
                setManualOsci(Number(e.target.value));
              }}
              className="type-tester__range"
              style={{ '--slider-pct': osciPct } as CSSProperties}
            />
          </div>

          <div className="gt__slider-group">
            <label htmlFor={sizeId} className="gt__slider-head">
              <span>{t('Размер', 'Size')}</span>
              <span className="gt__slider-val">{Math.round(fontSize)}px</span>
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

          <div className="gt__slider-group">
            <label htmlFor={trackingId} className="gt__slider-head">
              <span>{t('Трекинг', 'Tracking')}</span>
              <span className="gt__slider-val">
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
            className="gt__reset-btn"
            onClick={handleReset}
            aria-label={t('Сбросить настройки Goertek', 'Reset Goertek settings')}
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
