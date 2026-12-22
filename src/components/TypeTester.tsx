import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useNearViewport } from '../hooks/useNearViewport';
import { useLanguage } from '../i18n/LanguageContext';
import './TypeTester.css';

export interface TypeTesterFeature {
  id: string;
  label: string;
  featureTag: string;
  defaultEnabled?: boolean;
}

export interface TypeTesterCut {
  id: string;
  label: string;
  cssFontFamily: string;
  fontStyle?: 'normal' | 'italic';
  downloadUrl?: string;
  downloadFilename?: string;
}

export interface TypeTesterAxis {
  tag: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  defaultValue: number;
}

interface TypeTesterProps {
  fontName: string;
  cssFontFamily: string;
  author: string;
  downloadUrl?: string;
  downloadFilename?: string;
  hideDownload?: boolean;
  defaultText: string;
  defaultSize?: number;
  defaultTracking?: number;
  features?: TypeTesterFeature[];
  cuts?: TypeTesterCut[];
  axes?: TypeTesterAxis[];
  defaultCutIndex?: number;
  textTransform?: 'lowercase' | 'uppercase';
  stageLineHeight?: number;
  stagePaddingBlock?: string;
  stageInputPaddingTop?: string;
  stageInputPaddingBottom?: string;
  copyright?: string;
  placeholder?: string;
}

const SIZE_MIN = 40;
const SIZE_MAX = 136;
const TRACKING_MIN = -0.08;
const TRACKING_MAX = 0.14;

export function TypeTester({
  fontName,
  cssFontFamily,
  author,
  downloadUrl,
  downloadFilename,
  hideDownload = false,
  defaultText,
  defaultSize = 96,
  defaultTracking = -0.04,
  features = [],
  cuts = [],
  axes = [],
  defaultCutIndex = 0,
  textTransform,
  stageLineHeight,
  stagePaddingBlock,
  stageInputPaddingTop,
  stageInputPaddingBottom,
  copyright,
  placeholder,
}: TypeTesterProps) {
  const { t } = useLanguage();
  const resolvedPlaceholder = placeholder ?? t('Наберите текст…', 'Type here…');
  const [text, setText] = useState(defaultText);
  const [fontSize, setFontSize] = useState(defaultSize);
  const [tracking, setTracking] = useState(defaultTracking);
  const [isDark, setIsDark] = useState(false);
  const [activeCutIdx, setActiveCutIdx] = useState(() =>
    cuts.length > 0 ? Math.max(0, Math.min(defaultCutIndex, cuts.length - 1)) : 0,
  );
  const [axisValues, setAxisValues] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const a of axes) {
      initial[a.tag] = a.defaultValue;
    }
    return initial;
  });

  const [enabledFeatures, setEnabledFeatures] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const f of features) {
      initial[f.id] = Boolean(f.defaultEnabled);
    }
    return initial;
  });

  // Caret tracking for the default-visible bold blinking cursor
  const [caretPos, setCaretPos] = useState(defaultText.length);
  const [hasSelection, setHasSelection] = useState(false);
  const [isTyping, setIsTyping] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const sizeId = useId();
  const trackingId = useId();

  const fontEnabled = useNearViewport(rootRef, {
    rootMargin: '900px 0px 900px 0px',
    waitForHero: 'initial',
    once: true,
    unlockOnHeroAll: true,
  });

  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  const bumpTypingSolid = useCallback(() => {
    setIsTyping(true);
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      setIsTyping(false);
      typingTimerRef.current = null;
    }, 480);
  }, []);

  const syncCaretFromInput = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? start;
    setCaretPos(start);
    setHasSelection(start !== end);
  }, [text.length]);

  const toggleFeature = (id: string) => {
    setEnabledFeatures((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleReset = () => {
    setText(defaultText);
    setFontSize(defaultSize);
    setTracking(defaultTracking);
    setActiveCutIdx(
      cuts.length > 0 ? Math.max(0, Math.min(defaultCutIndex, cuts.length - 1)) : 0,
    );
    setCaretPos(defaultText.length);
    setHasSelection(false);
    const resetMap: Record<string, boolean> = {};
    for (const f of features) {
      resetMap[f.id] = Boolean(f.defaultEnabled);
    }
    setEnabledFeatures(resetMap);
    if (axes.length > 0) {
      const resetAxes: Record<string, number> = {};
      for (const a of axes) {
        resetAxes[a.tag] = a.defaultValue;
      }
      setAxisValues(resetAxes);
    }
  };

  const activeCut = cuts.length > 0 ? cuts[activeCutIdx] ?? cuts[0] : null;
  const resolvedCssFontFamily = activeCut ? activeCut.cssFontFamily : cssFontFamily;
  const resolvedDownloadUrl = activeCut ? activeCut.downloadUrl : downloadUrl;
  const resolvedDownloadFilename = activeCut ? activeCut.downloadFilename : downloadFilename;

  const fontFeatureSettings = useMemo(() => {
    if (features.length === 0) return undefined;
    return features
      .map((f) => `"${f.featureTag}" ${enabledFeatures[f.id] ? 1 : 0}`)
      .join(', ');
  }, [features, enabledFeatures]);

  const fontVariationSettings = useMemo(() => {
    if (axes.length === 0) return undefined;
    return axes.map((a) => `"${a.tag}" ${axisValues[a.tag] ?? a.defaultValue}`).join(', ');
  }, [axes, axisValues]);

  const stageStyle = useMemo<CSSProperties | undefined>(() => {
    if (
      stageLineHeight === undefined &&
      stagePaddingBlock === undefined &&
      stageInputPaddingTop === undefined &&
      stageInputPaddingBottom === undefined
    ) {
      return undefined;
    }
    return {
      ...(stageLineHeight !== undefined ? { '--tt-stage-lh': stageLineHeight } : {}),
      ...(stagePaddingBlock !== undefined ? { '--tt-stage-pad-block': stagePaddingBlock } : {}),
      ...(stageInputPaddingTop !== undefined ? { '--tt-input-pad-top': stageInputPaddingTop } : {}),
      ...(stageInputPaddingBottom !== undefined
        ? { '--tt-input-pad-bottom': stageInputPaddingBottom }
        : {}),
    } as CSSProperties;
  }, [stageLineHeight, stagePaddingBlock, stageInputPaddingTop, stageInputPaddingBottom]);

  const specimenStyle: CSSProperties = {
    fontFamily: fontEnabled ? `"${resolvedCssFontFamily}", Georgia, serif` : 'var(--font-body)',
    fontStyle: activeCut?.fontStyle,
    fontSize: `clamp(32px, ${((fontSize / 1200) * 100).toFixed(2)}vw, ${fontSize.toFixed(1)}px)`,
    letterSpacing: `${tracking.toFixed(3)}em`,
    fontFeatureSettings,
    fontVariationSettings,
    textTransform,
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
      className={`type-tester${isDark ? ' is-dark' : ''}`}
      aria-label={t(`Тайптестер шрифта ${fontName}`, `Type tester for ${fontName}`)}
    >
      <div className="type-tester__top">
        <div className="type-tester__identity">
          <span className="type-tester__name">{fontName}</span>
          <span className="type-tester__author">{author}</span>
        </div>

        <div className="type-tester__actions">
          <button
            type="button"
            className="type-tester__theme-btn"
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

          {!hideDownload && resolvedDownloadUrl && (
            <a
              href={resolvedDownloadUrl}
              download={resolvedDownloadFilename}
              className="type-tester__download-btn"
            >
              <span>{t('Скачать шрифт', 'Download font')}</span>
              <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                <path
                  d="M7 2v7.25M7 9.25 4 6.25M7 9.25l3-3M2.5 11.75h9"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </a>
          )}
        </div>
      </div>

      <div
        className="type-tester__stage"
        style={stageStyle}
        onClick={() => textareaRef.current?.focus()}
      >
        <div className="type-tester__stage-grid" style={specimenStyle}>
          <div className="type-tester__mirror" aria-hidden="true">
            <span>{beforeCaret}</span>
            {!hasSelection && (
              <span className={`type-tester__caret${isTyping ? ' is-solid' : ''}`} />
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
            onSelect={syncCaretFromInput}
            onKeyUp={syncCaretFromInput}
            onClick={syncCaretFromInput}
            onFocus={syncCaretFromInput}
            onBlur={() => {
              setHasSelection(false);
              setCaretPos(text.length);
            }}
            placeholder={resolvedPlaceholder}
            spellCheck={false}
            aria-label={t(
              `Поле ввода для тестирования шрифта ${fontName}`,
              `Text input for testing ${fontName}`,
            )}
            className="type-tester__input"
          />
        </div>
      </div>

      <div className="type-tester__footer">
        {(cuts.length > 0 || features.length > 0 || copyright) && (
          <div className="type-tester__footer-left">
            {cuts.length > 0 && (
              <div
                className="type-tester__features"
                role="group"
                aria-label={t('Начертание шрифта', 'Font style')}
              >
                {cuts.map((cut, idx) => {
                  const active = idx === activeCutIdx;
                  return (
                    <button
                      key={cut.id}
                      type="button"
                      aria-pressed={active}
                      className={`type-tester__feature-btn${active ? ' is-active' : ''}`}
                      onClick={() => setActiveCutIdx(idx)}
                    >
                      {cut.label}
                    </button>
                  );
                })}
              </div>
            )}

            {features.length > 0 && (
              <div
                className="type-tester__features"
                role="group"
                aria-label={t('Функции шрифта', 'Font features')}
              >
                {features.map((feat) => {
                  const active = Boolean(enabledFeatures[feat.id]);
                  return (
                    <button
                      key={feat.id}
                      type="button"
                      aria-pressed={active}
                      className={`type-tester__feature-btn${active ? ' is-active' : ''}`}
                      onClick={() => toggleFeature(feat.id)}
                    >
                      {feat.label}
                    </button>
                  );
                })}
              </div>
            )}

            {copyright && <p className="type-tester__copyright">{copyright}</p>}
          </div>
        )}

        <div className={`type-tester__controls${axes.length > 0 ? ' type-tester__controls--multi' : ''}`}>
          {axes.map((axis) => {
            const val = axisValues[axis.tag] ?? axis.defaultValue;
            const span = Math.max(1e-6, axis.max - axis.min);
            const pct = `${(((val - axis.min) / span) * 100).toFixed(2)}%`;
            const inputId = `${sizeId}-axis-${axis.tag}`;
            const step = axis.step ?? 1;
            const rawDisplay = Number.isInteger(step) ? Math.round(val) : val.toFixed(1);
            const displayVal = axis.min < 0 && val > 0 ? `+${rawDisplay}` : rawDisplay;
            return (
              <div key={axis.tag} className="type-tester__slider-group">
                <label htmlFor={inputId} className="type-tester__slider-head">
                  <span>{axis.label}</span>
                  <span className="type-tester__slider-val">{displayVal}</span>
                </label>
                <input
                  id={inputId}
                  type="range"
                  min={axis.min}
                  max={axis.max}
                  step={step}
                  value={val}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    setAxisValues((prev) => ({ ...prev, [axis.tag]: nextVal }));
                  }}
                  className="type-tester__range"
                  style={{ '--slider-pct': pct } as CSSProperties}
                />
              </div>
            );
          })}

          <div className="type-tester__slider-group">
            <label htmlFor={sizeId} className="type-tester__slider-head">
              <span>{t('Размер', 'Size')}</span>
              <span className="type-tester__slider-val">{Math.round(fontSize)}px</span>
            </label>
            <input
              id={sizeId}
              type="range"
              min={SIZE_MIN}
              max={SIZE_MAX}
              step={0.5}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="type-tester__range"
              style={{ '--slider-pct': sizePct } as CSSProperties}
            />
          </div>

          <div className="type-tester__slider-group">
            <label htmlFor={trackingId} className="type-tester__slider-head">
              <span>{t('Трекинг', 'Tracking')}</span>
              <span className="type-tester__slider-val">
                {displayTracking > 0 ? `+${displayTracking}` : displayTracking}
              </span>
            </label>
            <input
              id={trackingId}
              type="range"
              min={TRACKING_MIN}
              max={TRACKING_MAX}
              step={0.001}
              value={tracking}
              onChange={(e) => setTracking(Number(e.target.value))}
              className="type-tester__range"
              style={{ '--slider-pct': trackingPct } as CSSProperties}
            />
          </div>

          <button
            type="button"
            className="type-tester__reset-btn"
            onClick={handleReset}
            aria-label={t('Сбросить настройки тайптестера', 'Reset type tester settings')}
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
