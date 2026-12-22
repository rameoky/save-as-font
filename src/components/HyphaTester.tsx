import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import type { HyphaColorPalette, HyphaSceneController } from '../lib/hyphaScene';
import './HyphaTester.css';

const QUICK_WORDS: readonly string[] = ['HYPHA', 'FUNGI', 'SPORE', 'MOLD'];

const DEFAULT_TEXT = 'HYPHA';
const DEFAULT_MUTATION = 0.25;
const DEFAULT_GROWTH = 10;
const DEFAULT_SURFACE = 0.5;
const DEFAULT_BG = '#C0C899';

const FALLBACK_BG_SWATCHES = ['#C0C899', '#FDFE6E', '#FF7336', '#BC58CB', '#A38384', '#141414'];
const FALLBACK_PALETTE_GRADIENTS = [
  'linear-gradient(135deg, #f0f0df 0%, #ff7336 55%, #f0f0df 100%)',
  'linear-gradient(135deg, #f0f0df 0%, #fdfe6e 25%, #bc58cb 65%, #ff7336 100%)',
  'linear-gradient(135deg, #a38384 0%, #c0c899 35%, #fdfe6e 70%, #c0c899 100%)',
  'linear-gradient(135deg, #f0f0df 0%, #a38384 40%, #ff7336 72%, #bc58cb 100%)',
];

export function HyphaTester() {
  const { t } = useLanguage();
  const [isDark, setIsDark] = useState(false);
  const [text, setText] = useState(DEFAULT_TEXT);
  const [viewMode, setViewMode] = useState<'surface' | 'filaments'>('surface');
  const [paletteIdx, setPaletteIdx] = useState(0);
  const [bgHex, setBgHex] = useState(DEFAULT_BG);
  const [mutation, setMutation] = useState(DEFAULT_MUTATION);
  const [growth, setGrowth] = useState(DEFAULT_GROWTH);
  const [surface, setSurface] = useState(DEFAULT_SURFACE);
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState({ growing: true, progress: 0, letterCount: 5 });
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [shouldMountEngine, setShouldMountEngine] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<HyphaSceneController | null>(null);
  const palettesRef = useRef<readonly HyphaColorPalette[] | null>(null);

  const mutationId = useId();
  const growthId = useId();
  const surfaceId = useId();

  // Lazily mount the WebGL + WASM worker pool when the card nears the viewport
  useEffect(() => {
    const el = rootRef.current;
    if (!el || shouldMountEngine) return;
    const io = new IntersectionObserver(
      (items) => {
        if (items.some((it) => it.isIntersecting)) {
          setShouldMountEngine(true);
          io.disconnect();
        }
      },
      { rootMargin: '250px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shouldMountEngine]);

  useEffect(() => {
    if (!shouldMountEngine || !canvasHostRef.current) return;
    let cancelled = false;
    const host = canvasHostRef.current;

    void import('../lib/hyphaScene').then(({ createHyphaScene, HYPHA_PALETTES }) => {
      if (cancelled || !host) return;
      palettesRef.current = HYPHA_PALETTES;
      try {
        const ctrl = createHyphaScene(host, {
          onStatusChange: (next) => {
            if (!cancelled) setStatus(next);
          },
          onError: (msg) => {
            if (!cancelled) setEngineError(msg);
          },
        });
        ctrl.setBackground(bgHex);
        ctrl.setPalette(HYPHA_PALETTES[paletteIdx]);
        ctrl.setMutation(mutation);
        ctrl.setGrowth(growth);
        ctrl.setSurface(surface);
        ctrl.setViewMode(viewMode);
        ctrl.setText(text);
        controllerRef.current = ctrl;
        setEngineReady(true);
        setEngineError(null);
        setWebglUnavailable(false);
      } catch (err) {
        console.error('[Hypha] WebGL init failed:', err);
        if (!cancelled) setWebglUnavailable(true);
      }
    });

    return () => {
      cancelled = true;
      controllerRef.current?.dispose();
      controllerRef.current = null;
      setEngineReady(false);
    };
    // Mount once when approaching viewport; subsequent updates go through controller methods
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldMountEngine]);

  const handleTextChange = (next: string) => {
    const sanitized = next
      .toUpperCase()
      .replace(/[^A-Z ]/g, '')
      .replace(/\s+/g, ' ')
      .slice(0, 10);
    setText(sanitized);
    setPaused(false);
    controllerRef.current?.setPaused(false);
    controllerRef.current?.setText(sanitized);
  };

  const handlePaletteSelect = (idx: number) => {
    setPaletteIdx(idx);
    const pal = palettesRef.current?.[idx];
    if (pal) controllerRef.current?.setPalette(pal);
  };

  const handleBgSelect = (hex: string) => {
    setBgHex(hex);
    controllerRef.current?.setBackground(hex);
  };

  const handleViewMode = (mode: 'surface' | 'filaments') => {
    setViewMode(mode);
    controllerRef.current?.setViewMode(mode);
  };

  const handleTogglePause = () => {
    const next = !paused;
    setPaused(next);
    controllerRef.current?.setPaused(next);
  };

  const handleRegrow = () => {
    setPaused(false);
    controllerRef.current?.setPaused(false);
    controllerRef.current?.regrow();
  };

  const handleScreenshot = () => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const dataUrl = ctrl.takeScreenshot();
    const link = document.createElement('a');
    link.download = `hypha-${(text || 'letter').trim().toLowerCase()}-${Date.now()}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleReset = () => {
    setText(DEFAULT_TEXT);
    setViewMode('surface');
    setPaletteIdx(0);
    setBgHex(DEFAULT_BG);
    setMutation(DEFAULT_MUTATION);
    setGrowth(DEFAULT_GROWTH);
    setSurface(DEFAULT_SURFACE);
    setPaused(false);

    const ctrl = controllerRef.current;
    if (!ctrl) return;
    ctrl.setPaused(false);
    ctrl.setViewMode('surface');
    if (palettesRef.current?.[0]) ctrl.setPalette(palettesRef.current[0]);
    ctrl.setBackground(DEFAULT_BG);
    ctrl.setMutation(DEFAULT_MUTATION);
    ctrl.setGrowth(DEFAULT_GROWTH);
    ctrl.setSurface(DEFAULT_SURFACE);
    ctrl.setText(DEFAULT_TEXT);
    ctrl.regrow();
  };

  const mutationPct = `${((mutation / 0.6) * 100).toFixed(2)}%`;
  const growthPct = `${(((growth - 5) / 10) * 100).toFixed(2)}%`;
  const surfacePct = `${(surface * 100).toFixed(2)}%`;
  const progressPct = Math.round(status.progress * 100);

  const displayedEngineError = webglUnavailable
    ? t('WebGL недоступен в этом браузере', 'WebGL is unavailable in this browser')
    : engineError;

  return (
    <div
      ref={rootRef}
      className={`hy${isDark ? ' is-dark' : ''}`}
      aria-label={t(
        'Интерактивный 3D-генератор мицелия Hypha',
        'Interactive 3D Hypha mycelium generator',
      )}
    >
      {/* Top Bar */}
      <div className="hy__top">
        <div className="hy__identity">
          <span className="hy__name">Hypha</span>
          <span className="hy__author">Pentagram, Counterpoint Studio</span>
        </div>

        <div className="hy__actions">
          <span className="hy__status-pill" role="status">
            {status.growing && !paused && <span className="hy__live-dot" aria-hidden="true" />}
            <span>
              {!engineReady
                ? t('Загрузка…', 'Loading…')
                : paused
                  ? t('Пауза', 'Paused')
                  : status.growing
                    ? t(`Рост ${progressPct}%`, `Growing ${progressPct}%`)
                    : t('Готово', 'Ready')}
            </span>
          </span>

          <button type="button" className="hy__action-btn" onClick={handleTogglePause}>
            {paused ? t('Продолжить', 'Resume') : t('Пауза', 'Pause')}
          </button>

          <button type="button" className="hy__action-btn" onClick={handleRegrow}>
            {t('Перерастить', 'Regrow')}
          </button>

          <button
            type="button"
            className="hy__action-btn hy__action-btn--primary"
            onClick={handleScreenshot}
            disabled={!engineReady}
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
            className="hy__theme-btn"
            onClick={() => setIsDark((prev) => !prev)}
            aria-label={
              isDark
                ? t('Светлая тема карточки', 'Switch card to light theme')
                : t('Тёмная тема карточки', 'Switch card to dark theme')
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

      {/* Toolbar */}
      <div className="hy__toolbar">
        <div className="hy__word-group">
          <input
            type="text"
            value={text}
            maxLength={10}
            onChange={(e) => handleTextChange(e.target.value)}
            placeholder="HYPHA"
            aria-label={t(
              'Слово для выращивания (латиница A–Z)',
              'Word to grow (Latin A–Z)',
            )}
            className="hy__word-input"
            spellCheck={false}
          />

          <div
            className="hy__pill-group"
            role="group"
            aria-label={t('Быстрые слова', 'Preset words')}
          >
            {QUICK_WORDS.map((word) => (
              <button
                key={word}
                type="button"
                className={`hy__pill-tab${text === word ? ' is-active' : ''}`}
                onClick={() => handleTextChange(word)}
              >
                {word}
              </button>
            ))}
          </div>
        </div>

        <div className="hy__bar-right">
          <div
            className="hy__pill-group"
            role="tablist"
            aria-label={t('Режим отображения', 'Display mode')}
          >
            {(
              [
                ['surface', 'Поверхность', 'Surface'],
                ['filaments', 'Нити', 'Filaments'],
              ] as const
            ).map(([id, labelRu, labelEn]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={viewMode === id}
                className={`hy__pill-tab${viewMode === id ? ' is-active' : ''}`}
                onClick={() => handleViewMode(id)}
              >
                {t(labelRu, labelEn)}
              </button>
            ))}
          </div>

          <div
            className="hy__pill-group"
            role="group"
            aria-label={t('Палитра градиента', 'Gradient palette')}
          >
            {FALLBACK_PALETTE_GRADIENTS.map((grad, idx) => (
              <button
                key={idx}
                type="button"
                className={`hy__palette-btn${paletteIdx === idx ? ' is-active' : ''}`}
                onClick={() => handlePaletteSelect(idx)}
                aria-label={t(`Палитра ${idx + 1}`, `Palette ${idx + 1}`)}
                aria-pressed={paletteIdx === idx}
              >
                <span className="hy__palette-dot" style={{ background: grad }} aria-hidden="true" />
              </button>
            ))}
          </div>

          <div
            className="hy__swatches"
            role="group"
            aria-label={t('Цвет фона сцены', 'Scene background color')}
          >
            {FALLBACK_BG_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                className={`hy__swatch${bgHex === hex ? ' is-active' : ''}`}
                style={{ backgroundColor: hex }}
                onClick={() => handleBgSelect(hex)}
                aria-label={t(`Фон ${hex}`, `Background ${hex}`)}
                aria-pressed={bgHex === hex}
              />
            ))}
          </div>
        </div>
      </div>

      {/* 3D WebGL Stage */}
      <div className="hy__stage" style={{ backgroundColor: bgHex }}>
        <div ref={canvasHostRef} className="hy__canvas-host" />
        {(displayedEngineError || !engineReady) && (
          <div className="hy__loading-overlay">
            {displayedEngineError ?? t('Загрузка 3D-генератора Hypha…', 'Loading 3D Hypha generator…')}
          </div>
        )}
        <span className="hy__hint">
          {t('Потяните, чтобы повернуть в 3D', 'Drag to orbit in 3D')}
        </span>
      </div>

      {/* Footer */}
      <div className="hy__footer">
        <p className="type-tester__copyright">Hypha © 2020 Pentagram, Counterpoint Studio</p>

        <div className="hy__controls">
          <div className="hy__slider-group">
            <label htmlFor={mutationId} className="hy__slider-head">
              <span>{t('Мутация', 'Mutation')}</span>
              <span className="hy__slider-val">{Math.round((mutation / 0.6) * 100)}%</span>
            </label>
            <input
              id={mutationId}
              type="range"
              min={0}
              max={0.6}
              step={0.01}
              value={mutation}
              onChange={(e) => {
                const v = Number(e.target.value);
                setMutation(v);
                controllerRef.current?.setMutation(v);
              }}
              className="type-tester__range"
              style={{ '--slider-pct': mutationPct } as CSSProperties}
            />
          </div>

          <div className="hy__slider-group">
            <label htmlFor={growthId} className="hy__slider-head">
              <span>{t('Рост', 'Growth')}</span>
              <span className="hy__slider-val">{growth.toFixed(1)}</span>
            </label>
            <input
              id={growthId}
              type="range"
              min={5}
              max={15}
              step={0.1}
              value={growth}
              onChange={(e) => {
                const v = Number(e.target.value);
                setGrowth(v);
                controllerRef.current?.setGrowth(v);
              }}
              className="type-tester__range"
              style={{ '--slider-pct': growthPct } as CSSProperties}
            />
          </div>

          <div className="hy__slider-group">
            <label htmlFor={surfaceId} className="hy__slider-head">
              <span>{t('Поверхность', 'Surface')}</span>
              <span className="hy__slider-val">{Math.round(surface * 100)}%</span>
            </label>
            <input
              id={surfaceId}
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={surface}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSurface(v);
                controllerRef.current?.setSurface(v);
              }}
              className="type-tester__range"
              style={{ '--slider-pct': surfacePct } as CSSProperties}
            />
          </div>

          <button
            type="button"
            className="hy__reset-btn"
            onClick={handleReset}
            aria-label={t('Сбросить настройки Hypha', 'Reset Hypha settings')}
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
