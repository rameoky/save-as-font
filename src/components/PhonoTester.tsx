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
import './PhonoTester.css';

const AUDIO_MODES: Array<{ id: AudioSourceMode; labelRu: string; labelEn: string }> = [
  { id: 'manual', labelRu: 'Ползунки', labelEn: 'Sliders' },
  { id: 'demo', labelRu: 'Музыка', labelEn: 'Music' },
];

const DEFAULT_TEXT = 'Phono Voice';
const AXIS_MIN = 1;
const AXIS_MAX = 100;
const DEFAULT_HIFQ = 41;
const DEFAULT_MDFQ = 35;
const DEFAULT_LOFQ = 70;
const DEFAULT_TONE = 50;
const DEFAULT_SIZE = 96;
const SIZE_MIN = 48;
const SIZE_MAX = 160;
const DEFAULT_TRACKING = 0;
const TRACKING_MIN = -0.06;
const TRACKING_MAX = 0.14;

export function PhonoTester() {
  const { t } = useLanguage();
  const [isDark, setIsDark] = useState(true);
  const [text, setText] = useState(DEFAULT_TEXT);
  const [caretPos, setCaretPos] = useState(DEFAULT_TEXT.length);
  const [hasSelection, setHasSelection] = useState(false);
  const [isTyping, setIsTyping] = useState(false);

  const [hifq, setHifq] = useState(DEFAULT_HIFQ);
  const [mdfq, setMdfq] = useState(DEFAULT_MDFQ);
  const [lofq, setLofq] = useState(DEFAULT_LOFQ);
  const [tone, setTone] = useState(DEFAULT_TONE);
  const [fontSize, setFontSize] = useState(DEFAULT_SIZE);
  const [tracking, setTracking] = useState(DEFAULT_TRACKING);

  const audio = useAudioReactive('/audio/omfg-hello.mp3');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const meterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const hifqId = useId();
  const mdfqId = useId();
  const lofqId = useId();
  const toneId = useId();
  const sizeId = useId();
  const trackingId = useId();

  const isAudioLive = audio.mode === 'demo';
  const audioModeRef = useRef(audio.mode);
  audioModeRef.current = audio.mode;
  const stopAudio = audio.stop;

  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    };
  }, []);

  // Viewport gating: pause audio/animation when scrolled off-screen
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        if (!visible && audioModeRef.current === 'demo') {
          stopAudio();
        }
      },
      { rootMargin: '120px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [stopAudio]);

  // In Music mode: HIFQ <- treble, MDFQ <- mid, LOFQ <- bass; TONE remains user-adjustable (1..100)
  const effHifq = isAudioLive ? Math.round(1 + audio.treble * 99) : hifq;
  const effMdfq = isAudioLive ? Math.round(1 + audio.mid * 99) : mdfq;
  const effLofq = isAudioLive ? Math.round(1 + audio.bass * 99) : lofq;

  const meterPctVal = isAudioLive
    ? Math.round(Math.min(100, audio.level * 100))
    : Math.round((effHifq + effMdfq + effLofq) / 3);

  // Draw live 16-bar frequency meter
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

  const handleFreqAxisChange = (axis: 'hifq' | 'mdfq' | 'lofq', value: number) => {
    if (isAudioLive) {
      audio.stop();
      setHifq(axis === 'hifq' ? value : effHifq);
      setMdfq(axis === 'mdfq' ? value : effMdfq);
      setLofq(axis === 'lofq' ? value : effLofq);
      return;
    }
    if (axis === 'hifq') setHifq(value);
    else if (axis === 'mdfq') setMdfq(value);
    else setLofq(value);
  };

  const handleRandom = () => {
    setTone(1 + Math.floor(Math.random() * 100));
    if (!isAudioLive) {
      setHifq(1 + Math.floor(Math.random() * 100));
      setMdfq(1 + Math.floor(Math.random() * 100));
      setLofq(1 + Math.floor(Math.random() * 100));
    }
  };

  const handleReset = () => {
    audio.stop();
    setText(DEFAULT_TEXT);
    setCaretPos(DEFAULT_TEXT.length);
    setHasSelection(false);
    setHifq(DEFAULT_HIFQ);
    setMdfq(DEFAULT_MDFQ);
    setLofq(DEFAULT_LOFQ);
    setTone(DEFAULT_TONE);
    setFontSize(DEFAULT_SIZE);
    setTracking(DEFAULT_TRACKING);
  };

  const fontEnabled = useNearViewport(rootRef, {
    rootMargin: '900px 0px 900px 0px',
    waitForHero: 'all',
    once: true,
  });

  const specimenStyle: CSSProperties = {
    fontFamily: fontEnabled ? "'Title-Phono', sans-serif" : 'var(--font-body)',
    fontSize: `${fontSize}px`,
    letterSpacing: `${tracking}em`,
    fontVariationSettings: `"HIFQ" ${effHifq}, "MDFQ" ${effMdfq}, "LOFQ" ${effLofq}, "TONE" ${tone}`,
  };

  const clampedCaret = Math.max(0, Math.min(caretPos, text.length));
  const beforeCaret = text.slice(0, clampedCaret);
  const afterCaret = text.slice(clampedCaret);

  const axisPct = (val: number) =>
    `${(((val - AXIS_MIN) / (AXIS_MAX - AXIS_MIN)) * 100).toFixed(2)}%`;
  const sizePct = `${(((fontSize - SIZE_MIN) / (SIZE_MAX - SIZE_MIN)) * 100).toFixed(2)}%`;
  const trackingPct = `${(((tracking - TRACKING_MIN) / (TRACKING_MAX - TRACKING_MIN)) * 100).toFixed(2)}%`;
  const displayTracking = Math.round(tracking * 100);

  return (
    <div
      ref={rootRef}
      className={`pht${isDark ? ' is-dark' : ''}`}
      aria-label={t(
        'Интерактивный звукочувствительный тайптестер Phono',
        'Interactive sound-reactive Phono type tester',
      )}
    >
      {/* Top Bar — NO download button (beta by request only) */}
      <div className="pht__top">
        <div className="pht__identity">
          <span className="pht__name">Phono</span>
          <span className="pht__author">{t('Пауль Эслаге', 'Paul Eslage')}</span>
        </div>

        <div className="pht__actions">
          <div
            className="pht__meter-wrap"
            aria-label={t(
              `Уровень сигнала ${meterPctVal}%`,
              `Signal level ${meterPctVal}%`,
            )}
          >
            <canvas
              ref={meterCanvasRef}
              width={64}
              height={18}
              className="pht__meter-canvas"
              aria-hidden="true"
            />
            <span className="pht__meter-val">{meterPctVal}%</span>
          </div>

          <button
            type="button"
            className="pht__random-btn"
            onClick={handleRandom}
            title={t('Случайное состояние', 'Randomize state')}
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
            className="pht__theme-btn"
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

      {/* Audio Source Mode Switcher */}
      <div className="pht__audio-bar">
        <div
          className="pht__pill-group"
          role="tablist"
          aria-label={t('Режим работы', 'Operating mode')}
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
                className={`pht__pill-tab${active ? ' is-active' : ''}`}
                onClick={() => handleModeClick(m.id)}
              >
                {active && isDemoTab && !loading && (
                  <span className="pht__live-dot" aria-hidden="true" />
                )}
                <span>{loading ? t('Загрузка…', 'Loading…') : t(m.labelRu, m.labelEn)}</span>
              </button>
            );
          })}
        </div>

        <span className="pht__axes-badge">
          HIFQ {effHifq} · MDFQ {effMdfq} · LOFQ {effLofq} · TONE {tone}
        </span>
      </div>

      {audio.error && (
        <div className="pht__error-pill" role="status">
          {audio.error}
        </div>
      )}

      {/* Editable Variable Font Stage */}
      <div className="pht__stage" onClick={() => textareaRef.current?.focus()}>
        <div className="pht__stage-grid" style={specimenStyle}>
          <div className="pht__mirror" aria-hidden="true">
            <span>{beforeCaret}</span>
            {!hasSelection && (
              <span className={`pht__caret${isTyping ? ' is-solid' : ''}`} />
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
              'Поле ввода для тестирования шрифта Phono',
              'Text input for testing the Phono typeface',
            )}
            className="pht__input"
          />
        </div>
      </div>

      {/* 4 Variable Axes: HIFQ / MDFQ / LOFQ / TONE */}
      <div className="pht__axes">
        <div className="pht__slider-group">
          <label htmlFor={hifqId} className="pht__slider-head">
            <span>{isAudioLive ? t('HIFQ · Высокие', 'HIFQ · High') : 'HIFQ'}</span>
            <span className="pht__slider-val">{String(effHifq).padStart(3, '0')}</span>
          </label>
          <input
            id={hifqId}
            type="range"
            min={AXIS_MIN}
            max={AXIS_MAX}
            step={1}
            value={effHifq}
            onChange={(e) => handleFreqAxisChange('hifq', Number(e.target.value))}
            className="type-tester__range"
            style={{ '--slider-pct': axisPct(effHifq) } as CSSProperties}
          />
        </div>

        <div className="pht__slider-group">
          <label htmlFor={mdfqId} className="pht__slider-head">
            <span>{isAudioLive ? t('MDFQ · Средние', 'MDFQ · Mid') : 'MDFQ'}</span>
            <span className="pht__slider-val">{String(effMdfq).padStart(3, '0')}</span>
          </label>
          <input
            id={mdfqId}
            type="range"
            min={AXIS_MIN}
            max={AXIS_MAX}
            step={1}
            value={effMdfq}
            onChange={(e) => handleFreqAxisChange('mdfq', Number(e.target.value))}
            className="type-tester__range"
            style={{ '--slider-pct': axisPct(effMdfq) } as CSSProperties}
          />
        </div>

        <div className="pht__slider-group">
          <label htmlFor={lofqId} className="pht__slider-head">
            <span>{isAudioLive ? t('LOFQ · Низкие', 'LOFQ · Low') : 'LOFQ'}</span>
            <span className="pht__slider-val">{String(effLofq).padStart(3, '0')}</span>
          </label>
          <input
            id={lofqId}
            type="range"
            min={AXIS_MIN}
            max={AXIS_MAX}
            step={1}
            value={effLofq}
            onChange={(e) => handleFreqAxisChange('lofq', Number(e.target.value))}
            className="type-tester__range"
            style={{ '--slider-pct': axisPct(effLofq) } as CSSProperties}
          />
        </div>

        <div className="pht__slider-group">
          <label htmlFor={toneId} className="pht__slider-head">
            <span>{t('TONE · Тембр', 'TONE · Timbre')}</span>
            <span className="pht__slider-val">{String(tone).padStart(3, '0')}</span>
          </label>
          <input
            id={toneId}
            type="range"
            min={AXIS_MIN}
            max={AXIS_MAX}
            step={1}
            value={tone}
            onChange={(e) => setTone(Number(e.target.value))}
            className="type-tester__range"
            style={{ '--slider-pct': axisPct(tone) } as CSSProperties}
          />
        </div>
      </div>

      {/* Footer — copyright + Size / Tracking / Reset */}
      <div className="pht__footer">
        <p className="type-tester__copyright">
          {t(
            'Phono © 2022 Paul Eslage (музыка: OMFG — Hello)',
            'Phono © 2022 Paul Eslage (music: OMFG — Hello)',
          )}
        </p>

        <div className="pht__controls">
          <div className="pht__slider-group">
            <label htmlFor={sizeId} className="pht__slider-head">
              <span>{t('Размер', 'Size')}</span>
              <span className="pht__slider-val">{Math.round(fontSize)}px</span>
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

          <div className="pht__slider-group">
            <label htmlFor={trackingId} className="pht__slider-head">
              <span>{t('Трекинг', 'Tracking')}</span>
              <span className="pht__slider-val">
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
            className="pht__reset-btn"
            onClick={handleReset}
            aria-label={t('Сбросить настройки Phono', 'Reset Phono settings')}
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
