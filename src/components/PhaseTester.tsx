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
import { useAudioReactive, type AudioSourceMode } from '../lib/useAudioReactive';
import './PhaseTester.css';

interface PhaseFamily {
  id: string;
  label: string;
  cssFamily: string;
}

const PHASE_FAMILIES: readonly PhaseFamily[] = [
  { id: 'a', label: 'M1-A', cssFamily: "'Phase-A', sans-serif" },
  { id: 'b', label: 'M1-B', cssFamily: "'Phase-B', sans-serif" },
  { id: 'c', label: 'M1-C', cssFamily: "'Phase-C', sans-serif" },
  { id: 'd', label: 'M2-D', cssFamily: "'Phase-D', sans-serif" },
  { id: 'e', label: 'M2-E', cssFamily: "'Phase-E', sans-serif" },
  { id: 'f', label: 'M1M2-F', cssFamily: "'Phase-F', sans-serif" },
  { id: 'g', label: 'M1M2-G', cssFamily: "'Phase-G', sans-serif" },
];

const FEATURE_TAGS: readonly string[] = ['ss01', 'ss02', 'ss03', 'ss04', 'onum', 'case'];

const AUDIO_MODES: Array<{ id: AudioSourceMode; labelRu: string; labelEn: string }> = [
  { id: 'manual', labelRu: 'Ползунки', labelEn: 'Sliders' },
  { id: 'demo', labelRu: 'Музыка', labelEn: 'Music' },
];

const DEFAULT_TEXT = 'Type Phase';
const DEFAULT_FAMILY_INDEX = 6; // M1M2-G
const DEFAULT_PH1 = 39;
const DEFAULT_PH2 = 66;
const DEFAULT_PH3 = 42;
const DEFAULT_SIZE = 108;
const SIZE_MIN = 48;
const SIZE_MAX = 160;
const DEFAULT_TRACKING = 0;
const TRACKING_MIN = -0.06;
const TRACKING_MAX = 0.14;

export function PhaseTester() {
  const { t } = useLanguage();
  const [isDark, setIsDark] = useState(true);
  const [familyIndex, setFamilyIndex] = useState(DEFAULT_FAMILY_INDEX);
  const [text, setText] = useState(DEFAULT_TEXT);
  const [caretPos, setCaretPos] = useState(DEFAULT_TEXT.length);
  const [hasSelection, setHasSelection] = useState(false);
  const [isTyping, setIsTyping] = useState(false);

  const [ph1, setPh1] = useState(DEFAULT_PH1);
  const [ph2, setPh2] = useState(DEFAULT_PH2);
  const [ph3, setPh3] = useState(DEFAULT_PH3);
  const [fontSize, setFontSize] = useState(DEFAULT_SIZE);
  const [tracking, setTracking] = useState(DEFAULT_TRACKING);

  const [enabledFeatures, setEnabledFeatures] = useState<Record<string, boolean>>({});

  const audio = useAudioReactive();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const meterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const fontEnabled = useNearViewport(rootRef, {
    rootMargin: '900px 0px 900px 0px',
    waitForHero: 'all',
    once: true,
  });

  const ph1Id = useId();
  const ph2Id = useId();
  const ph3Id = useId();
  const sizeId = useId();
  const trackingId = useId();

  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    };
  }, []);

  const isAudioLive = audio.mode === 'demo';

  // Pure Phase (main-0.0.1.js) frequency split with zero global-volume bleed:
  // PH1 ('phon') <- Highs (> 4 kHz), PH2 ('phtw') <- Mids (400 Hz–6 kHz), PH3 ('phth') <- Bass (< 500 Hz)
  const effPh1 = isAudioLive ? Math.round(audio.treble * 100) : ph1;
  const effPh2 = isAudioLive ? Math.round(audio.mid * 100) : ph2;
  const effPh3 = isAudioLive ? Math.round(audio.bass * 100) : ph3;

  const meterPctVal = isAudioLive
    ? Math.round(Math.min(100, audio.level * 100))
    : Math.round((effPh1 + effPh2 + effPh3) / 3);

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

  const handleAxisChange = (axis: 1 | 2 | 3, value: number) => {
    if (isAudioLive) {
      audio.stop();
      setPh1(axis === 1 ? value : effPh1);
      setPh2(axis === 2 ? value : effPh2);
      setPh3(axis === 3 ? value : effPh3);
      return;
    }
    if (axis === 1) setPh1(value);
    else if (axis === 2) setPh2(value);
    else setPh3(value);
  };

  const handleRandom = () => {
    const nextFamily = Math.floor(Math.random() * PHASE_FAMILIES.length);
    setFamilyIndex(nextFamily);
    if (!isAudioLive) {
      setPh1(Math.floor(Math.random() * 101));
      setPh2(Math.floor(Math.random() * 101));
      setPh3(Math.floor(Math.random() * 101));
    }
  };

  const toggleFeature = (tag: string) => {
    setEnabledFeatures((prev) => ({
      ...prev,
      [tag]: !prev[tag],
    }));
  };

  const handleReset = () => {
    audio.stop();
    setText(DEFAULT_TEXT);
    setCaretPos(DEFAULT_TEXT.length);
    setHasSelection(false);
    setFamilyIndex(DEFAULT_FAMILY_INDEX);
    setPh1(DEFAULT_PH1);
    setPh2(DEFAULT_PH2);
    setPh3(DEFAULT_PH3);
    setFontSize(DEFAULT_SIZE);
    setTracking(DEFAULT_TRACKING);
    setEnabledFeatures({});
  };

  const activeFamily = PHASE_FAMILIES[familyIndex] ?? PHASE_FAMILIES[DEFAULT_FAMILY_INDEX];
  const featureSettings = FEATURE_TAGS.filter((tag) => enabledFeatures[tag])
    .map((tag) => `"${tag}" 1`)
    .join(', ');

  const specimenStyle: CSSProperties = {
    fontFamily: fontEnabled ? activeFamily.cssFamily : 'var(--font-body)',
    fontSize: `${fontSize}px`,
    letterSpacing: `${tracking}em`,
    fontVariationSettings: `"phon" ${effPh1}, "phtw" ${effPh2}, "phth" ${effPh3}`,
    fontFeatureSettings: featureSettings || 'normal',
  };

  const clampedCaret = Math.max(0, Math.min(caretPos, text.length));
  const beforeCaret = text.slice(0, clampedCaret);
  const afterCaret = text.slice(clampedCaret);

  const ph1Pct = `${effPh1}%`;
  const ph2Pct = `${effPh2}%`;
  const ph3Pct = `${effPh3}%`;
  const sizePct = `${(((fontSize - SIZE_MIN) / (SIZE_MAX - SIZE_MIN)) * 100).toFixed(2)}%`;
  const trackingPct = `${(((tracking - TRACKING_MIN) / (TRACKING_MAX - TRACKING_MIN)) * 100).toFixed(2)}%`;
  const displayTracking = Math.round(tracking * 100);

  return (
    <div
      ref={rootRef}
      className={`ph${isDark ? ' is-dark' : ''}`}
      aria-label={t(
        'Интерактивный вариативный тайптестер Phase',
        'Interactive variable Phase type tester',
      )}
    >
      {/* Top Bar — no download button to respect Elias Hanzer's license */}
      <div className="ph__top">
        <div className="ph__identity">
          <span className="ph__name">Phase</span>
          <span className="ph__author">{t('Элиас Ханцер, Флориан Зиа', 'Elias Hanzer, Florian Zia')}</span>
        </div>

        <div className="ph__actions">
          <div
            className="ph__meter-wrap"
            aria-label={t(`Уровень сигнала ${meterPctVal}%`, `Signal level ${meterPctVal}%`)}
          >
            <canvas
              ref={meterCanvasRef}
              width={64}
              height={18}
              className="ph__meter-canvas"
              aria-hidden="true"
            />
            <span className="ph__meter-val">{meterPctVal}%</span>
          </div>

          <button
            type="button"
            className="ph__random-btn"
            onClick={handleRandom}
            title={t('Случайное состояние', 'Random state')}
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M2.5 4.5h2.2l6.6 7h2.2M13.5 11.5l-1.8-1.8M13.5 11.5l-1.8 1.8M2.5 11.5h2.2l1.6-1.7M9.7 6.2l1.6-1.7h2.2M13.5 4.5l-1.8-1.8M13.5 4.5l-1.8 1.8"
                stroke="currentColor"
                strokeWidth="1.45"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>{t('Случайно', 'Random')}</span>
          </button>

          <button
            type="button"
            className="ph__theme-btn"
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

      {/* Audio Source (built-in track, zero permissions) & 7 Phase Families */}
      <div className="ph__audio-bar">
        <div className="ph__pill-group" role="tablist" aria-label={t('Режим работы', 'Mode')}>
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
                className={`ph__pill-tab${active ? ' is-active' : ''}`}
                onClick={() => handleModeClick(m.id)}
              >
                {active && isDemoTab && !loading && (
                  <span className="ph__live-dot" aria-hidden="true" />
                )}
                <span>{loading ? t('Загрузка…', 'Loading…') : t(m.labelRu, m.labelEn)}</span>
              </button>
            );
          })}
        </div>

        <div className="ph__bar-controls">
          <div
            className="ph__pill-group"
            role="tablist"
            aria-label={t('Модульная семья Phase', 'Phase modular family')}
          >
            {PHASE_FAMILIES.map((fam, idx) => {
              const active = idx === familyIndex;
              return (
                <button
                  key={fam.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`ph__pill-tab${active ? ' is-active' : ''}`}
                  onClick={() => setFamilyIndex(idx)}
                >
                  {fam.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {audio.error && (
        <div className="ph__error-pill" role="status">
          {audio.error}
        </div>
      )}

      {/* Editable Variable Font Stage */}
      <div className="ph__stage" onClick={() => textareaRef.current?.focus()}>
        <div className="ph__stage-grid" style={specimenStyle}>
          <div className="ph__mirror" aria-hidden="true">
            <span>{beforeCaret}</span>
            {!hasSelection && (
              <span className={`ph__caret${isTyping ? ' is-solid' : ''}`} />
            )}
            <span>{afterCaret}&#8203;</span>
          </div>

          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              const pos = e.target.selectionStart ?? e.target.value.length;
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
            placeholder={t('Наберите текст…', 'Type something…')}
            spellCheck={false}
            aria-label={t(
              'Поле ввода для тестирования шрифта Phase',
              'Text input for testing the Phase typeface',
            )}
            className="ph__input"
          />
        </div>
      </div>

      {/* Primary Variable Axes: PH1 / PH2 / PH3 */}
      <div className="ph__axes">
        <div className="ph__slider-group">
          <label htmlFor={ph1Id} className="ph__slider-head">
            <span>{isAudioLive ? t('PH1 · > 4 кГц', 'PH1 · > 4 kHz') : 'PH1'}</span>
            <span className="ph__slider-val">{String(effPh1).padStart(3, '0')}</span>
          </label>
          <input
            id={ph1Id}
            type="range"
            min={0}
            max={100}
            step={1}
            value={effPh1}
            onChange={(e) => handleAxisChange(1, Number(e.target.value))}
            className="type-tester__range"
            style={{ '--slider-pct': ph1Pct } as CSSProperties}
          />
        </div>

        <div className="ph__slider-group">
          <label htmlFor={ph2Id} className="ph__slider-head">
            <span>{isAudioLive ? t('PH2 · 0.4–6 кГц', 'PH2 · 0.4–6 kHz') : 'PH2'}</span>
            <span className="ph__slider-val">{String(effPh2).padStart(3, '0')}</span>
          </label>
          <input
            id={ph2Id}
            type="range"
            min={0}
            max={100}
            step={1}
            value={effPh2}
            onChange={(e) => handleAxisChange(2, Number(e.target.value))}
            className="type-tester__range"
            style={{ '--slider-pct': ph2Pct } as CSSProperties}
          />
        </div>

        <div className="ph__slider-group">
          <label htmlFor={ph3Id} className="ph__slider-head">
            <span>{isAudioLive ? t('PH3 · < 500 Гц', 'PH3 · < 500 Hz') : 'PH3'}</span>
            <span className="ph__slider-val">{String(effPh3).padStart(3, '0')}</span>
          </label>
          <input
            id={ph3Id}
            type="range"
            min={0}
            max={100}
            step={1}
            value={effPh3}
            onChange={(e) => handleAxisChange(3, Number(e.target.value))}
            className="type-tester__range"
            style={{ '--slider-pct': ph3Pct } as CSSProperties}
          />
        </div>
      </div>

      {/* Stylistic Sets & Active Family Indicator */}
      <div className="ph__features-row">
        <div
          className="ph__features"
          role="group"
          aria-label={t('Стилистические наборы OpenType', 'OpenType stylistic sets')}
        >
          {FEATURE_TAGS.map((tag) => {
            const active = Boolean(enabledFeatures[tag]);
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={active}
                className={`ph__feature-btn${active ? ' is-active' : ''}`}
                onClick={() => toggleFeature(tag)}
              >
                {tag}
              </button>
            );
          })}
        </div>
        <span className="ph__selected-label">Phase-{activeFamily.label}</span>
      </div>

      {/* Footer — copyright + Size / Tracking sliders */}
      <div className="ph__footer">
        <p className="type-tester__copyright">
          {t(
            'Phase © 2017–2018 Elias Hanzer (музыка: OMFG — Hello)',
            'Phase © 2017–2018 Elias Hanzer (music: OMFG — Hello)',
          )}
        </p>

        <div className="ph__controls">
          <div className="ph__slider-group">
            <label htmlFor={sizeId} className="ph__slider-head">
              <span>{t('Размер', 'Size')}</span>
              <span className="ph__slider-val">{Math.round(fontSize)}px</span>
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

          <div className="ph__slider-group">
            <label htmlFor={trackingId} className="ph__slider-head">
              <span>{t('Трекинг', 'Tracking')}</span>
              <span className="ph__slider-val">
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
            className="ph__reset-btn"
            onClick={handleReset}
            aria-label={t('Сбросить настройки Phase', 'Reset Phase settings')}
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
