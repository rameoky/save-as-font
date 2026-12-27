import { MediaCaption } from './MediaCaption';
import { useLanguage } from '../i18n/LanguageContext';
import { ExpandableMedia } from './ExpandableMedia';
import { PhonoTester } from './PhonoTester';

export function PhonoSection() {
  const { t } = useLanguage();

  return (
    <section
      className="editorial-case-block"
      id="phono"
      aria-labelledby="phono-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2022</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="phono-heading">
              Phono
            </h3>
            <p className="editorial-case__author">{t('Пауль Эслаге', 'Paul Eslage')}</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    <>
                      Дипломный проект Пауля Эслаге из гамбургской школы дизайна{' '}
                      <strong>HAW Hamburg</strong> (лауреат <strong>TDC Young Ones 2023</strong>)
                      переводит в геометрию букв спектрограмму человеческой речи
                    </>,
                    <>
                      Paul Eslage’s thesis project at Hamburg’s <strong>HAW Hamburg</strong> (a{' '}
                      <strong>TDC Young Ones 2023</strong> winner) translates the spectrogram of
                      human speech into letter geometry
                    </>,
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    <>
                      У <strong>Phono</strong> четыре кастомные оси: высокие (HIFQ), средние (MDFQ)
                      и низкие (LOFQ) частоты управляют разными горизонтальными зонами знака, а ось
                      TONE отвечает за характер линии — от резкого угловатого контура до мягких
                      округлых штрихов. Одной и той же фразой можно передать тембр конкретного
                      голоса
                    </>,
                    <>
                      <strong>Phono</strong> has four custom axes: high (HIFQ), mid (MDFQ), and low
                      (LOFQ) frequencies drive different horizontal zones of each glyph, while the
                      TONE axis controls line character — from sharp, angular contours to soft,
                      rounded strokes. The exact same phrase can capture the timbre of a specific
                      voice
                    </>,
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      <figure className="editorial-case__spread">
        <ExpandableMedia aspectRatio={1331 / 960}>
          {({ isExpanded, toggle }) => (
            <button
              type="button"
              className={`expandable-media__img-btn${isExpanded ? ' is-expanded' : ''}`}
              onClick={toggle}
              aria-expanded={isExpanded}
              aria-label={
                isExpanded
                  ? t('Свернуть печатный спесимен Phono', 'Collapse Phono printed specimen')
                  : t('Увеличить печатный спесимен Phono', 'Expand Phono printed specimen')
              }
            >
              <img
                src="/media/phono/specimen.webp"
                alt={t(
                  'Печатный спесимен звукочувствительного вариативного шрифта Phono Пауля Эслаге (2022)',
                  'Printed specimen of Paul Eslage’s sound-sensitive variable typeface Phono (2022)',
                )}
                className="editorial-case__spread-img"
                style={{
                  filter: 'drop-shadow(0 10px 26px rgba(0, 0, 0, 0.08))',
                }}
                loading="lazy"
                draggable={false}
              />
            </button>
          )}
        </ExpandableMedia>
      </figure>

      <MediaCaption sourceKey="phono" />

      <div className="editorial-case__full">
        <PhonoTester />
      </div>
    </section>
  );
}
