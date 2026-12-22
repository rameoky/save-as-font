import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { useNearViewport } from '../hooks/useNearViewport';
import { useLanguage } from '../i18n/LanguageContext';
import './OcclusionTimeline.css';

type OccLetter = 'h' | 'm' | 'o' | 't' | 'f';

const OCC_LETTERS: OccLetter[] = ['h', 'm', 'o', 't', 'f'];
const YEARS = [0, 1, 2, 3, 4] as const;

const STAGE_DESCRIPTIONS: Record<number, { ru: string; en: string }> = {
  0: { ru: 'Свежий вырез на коре', en: 'Fresh cut in the bark' },
  1: { ru: 'Потемнение краёв', en: 'Darkening edges' },
  2: { ru: 'Наплыв новой коры', en: 'New bark rolling in' },
  3: { ru: 'Смыкание просветов', en: 'Closing counters' },
  4: { ru: 'Полная окклюзия', en: 'Full occlusion' },
};

const AUTO_STEP_MS = 1100;

export function OcclusionTimeline() {
  const { t } = useLanguage();
  const [letter, setLetter] = useState<OccLetter>('h');
  const [year, setYear] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isDark, setIsDark] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const sliderId = useId();
  const isNear = useNearViewport(rootRef, {
    rootMargin: '700px 0px 700px 0px',
    waitForHero: 'initial',
    once: true,
  });

  useEffect(() => {
    if (!isPlaying) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setIsPlaying(false);
      return;
    }

    const timer = window.setInterval(() => {
      setYear((prev) => (prev + 1) % 5);
    }, AUTO_STEP_MS);

    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const sliderPct = `${((year / 4) * 100).toFixed(2)}%`;

  const handleSliderChange = (value: number) => {
    if (isPlaying) setIsPlaying(false);
    setYear(Math.round(value));
  };

  const handleYearClick = (yr: number) => {
    if (isPlaying) setIsPlaying(false);
    setYear(yr);
  };

  const stageDesc = STAGE_DESCRIPTIONS[year];

  return (
    <div
      ref={rootRef}
      className={`occ-timeline${isDark ? ' is-dark' : ''}`}
      aria-label={t(
        'Сравнение зарастания коры бука и оцифрованных глифов по годам',
        'Year-by-year comparison of beech bark occlusion and digitized glyphs',
      )}
    >
      <div className="occ-timeline__top">
        <div className="occ-timeline__identity">
          <span className="occ-timeline__name">{t('Окклюзия по годам', 'Occlusion by year')}</span>
          <span className="occ-timeline__subtitle">{t('Год 0 — Год 4', 'Year 0 — Year 4')}</span>
        </div>

        <div className="occ-timeline__actions">
          <div
            className="occ-timeline__letters"
            role="tablist"
            aria-label={t('Выбор буквы', 'Select letter')}
          >
            {OCC_LETTERS.map((ch) => {
              const active = ch === letter;
              return (
                <button
                  key={ch}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`occ-timeline__letter-btn${active ? ' is-active' : ''}`}
                  onClick={() => setLetter(ch)}
                >
                  {ch}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className="occ-timeline__theme-btn"
            onClick={() => setIsDark((prev) => !prev)}
            aria-label={
              isDark
                ? t('Светлая тема сравнения', 'Switch comparison to light theme')
                : t('Тёмная тема сравнения', 'Switch comparison to dark theme')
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

      {/* Discrete parallel comparison stage (exact 320:484 bark aspect, no cropping or ghosts) */}
      <div className="occ-timeline__stage">
        <div className="occ-timeline__panel occ-timeline__panel--bark">
          <span className="occ-timeline__badge occ-timeline__badge--bark">
            {t('Кора бука', 'Beech bark')}
          </span>
          {isNear && (
            <img
              src={`/media/occlusion/bark/${letter}-y${year}.jpg`}
              alt={t(
                `Буква «${letter}» на коре бука, год ${year}`,
                `Letter “${letter}” carved in beech bark, year ${year}`,
              )}
              className="occ-timeline__img occ-timeline__img--bark"
              loading="lazy"
              decoding="async"
              draggable={false}
            />
          )}
        </div>

        <div className="occ-timeline__panel">
          <span className="occ-timeline__badge occ-timeline__badge--glyph">
            {t(`Начертание · Year ${year}`, `Cut · Year ${year}`)}
          </span>
          {isNear && (
            <img
              src={`/media/occlusion/glyph/${letter}-y${year}.png`}
              alt={t(
                `Оцифрованный глиф «${letter}», год ${year}`,
                `Digitized glyph “${letter}”, year ${year}`,
              )}
              className="occ-timeline__img occ-timeline__img--glyph"
              loading="lazy"
              decoding="async"
              draggable={false}
            />
          )}
        </div>
      </div>

      {/* Synchronized discrete timeline controls */}
      <div className="occ-timeline__footer">
        <div className="occ-timeline__caption-row">
          <label htmlFor={sliderId} className="occ-timeline__caption">
            <strong>{t(`Год ${year}`, `Year ${year}`)}</strong> · {t(stageDesc.ru, stageDesc.en)}
          </label>

          <button
            type="button"
            aria-pressed={isPlaying}
            className={`occ-timeline__play-btn${isPlaying ? ' is-active' : ''}`}
            onClick={() => setIsPlaying((prev) => !prev)}
          >
            {isPlaying ? (
              <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                <rect x="2" y="1.5" width="3" height="9" rx="1" />
                <rect x="7" y="1.5" width="3" height="9" rx="1" />
              </svg>
            ) : (
              <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                <path d="M2.5 1.8a.6.6 0 0 1 .9-.52l7 4.2a.6.6 0 0 1 0 1.04l-7 4.2A.6.6 0 0 1 2.5 10.2V1.8Z" />
              </svg>
            )}
            <span>{isPlaying ? t('Пауза', 'Pause') : t('Авто', 'Auto')}</span>
          </button>
        </div>

        <div className="occ-timeline__slider-wrap">
          <input
            id={sliderId}
            type="range"
            min={0}
            max={4}
            step={1}
            value={year}
            onChange={(e) => handleSliderChange(Number(e.target.value))}
            className="type-tester__range"
            style={{ '--slider-pct': sliderPct } as CSSProperties}
            aria-label={t(
              'Этап зарастания коры от 0 до 4 лет',
              'Bark occlusion stage from 0 to 4 years',
            )}
          />
        </div>

        <div
          className="occ-timeline__stops"
          role="group"
          aria-label={t('Переход к году', 'Jump to year')}
        >
          {YEARS.map((yr) => {
            const active = yr === year;
            return (
              <button
                key={yr}
                type="button"
                aria-pressed={active}
                className={`occ-timeline__year-btn${active ? ' is-active' : ''}`}
                onClick={() => handleYearClick(yr)}
              >
                {t(`Год ${yr}`, `Year ${yr}`)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
