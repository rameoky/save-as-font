import { MediaCaption } from './MediaCaption';
import { ExpandableMedia } from './ExpandableMedia';
import { TypeTester } from './TypeTester';
import { useLanguage } from '../i18n/LanguageContext';

export function MenschenalphabetSection() {
  const { t } = useLanguage();
  return (
    <section
      className="editorial-case-block"
      id="menschenalphabet"
      aria-labelledby="menschenalphabet-heading"
    >
      {/* Header aligned to right case column */}
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1534</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="menschenalphabet-heading">
              Menschenalphabet
            </h3>
            <p className="editorial-case__author">{t('Петер Флётнер', 'Peter Flötner')}</p>
            <div className="editorial-case__body">
              <p className="editorial-copy">
                {t(
                  <>
                    Спустя всего пять лет после возвышенного трактата Тори нюрнбергский резчик по
                    дереву Петер Флётнер делает с тем же самым человеческим телом ровно
                    противоположное. В <strong>Menschenalphabet</strong> люди сгибаются в мостик,
                    жмут друг другу руки <strong>(H)</strong>, падают вверх ногами{' '}
                    <strong>(M, W)</strong>, обнимаются в круг <strong>(O)</strong>. В{' '}
                    <strong>Q</strong> лежащий персонаж подпирает гигантскую дугу-колбасу. Когда
                    дизайнер Инго Циммерманн в 1997 году перевёл гравюры Флётнера в цифровой шрифт,
                    тогдашние операционки захлёбывались от сотен векторных точек в каждом глифе и отказывались их рендерить без ошибок. Прикол 1534 года оказался стресс-тестом
                    для компьютеров того времени
                  </>,
                  <>
                    Just five years after Tory’s lofty treatise, the Nuremberg woodcutter Peter
                    Flötner did the exact opposite with the same human body. In{' '}
                    <strong>Menschenalphabet</strong>, figures bend into bridges, shake hands{' '}
                    <strong>(H)</strong>, tumble upside down <strong>(M, W)</strong>, and curl
                    together into a ring <strong>(O)</strong>. In <strong>Q</strong>, a reclining
                    character props up a giant sausage-like arch. When designer Ingo Zimmermann
                    digitized Flötner’s woodcuts in 1997, the operating systems of the day choked on
                    hundreds of vector nodes per glyph and refused to render them without errors. A
                    1534 visual joke ended up stress-testing the computers of its era
                  </>,
                )}
              </p>
            </div>
          </div>
        </header>
      </div>

      {/* Woodcut plate image with smooth in-flow full-width expansion */}
      <figure className="editorial-case__spread">
        <ExpandableMedia aspectRatio={1778 / 1080}>
          {({ isExpanded, toggle }) => (
            <button
              type="button"
              className={`expandable-media__img-btn${isExpanded ? ' is-expanded' : ''}`}
              onClick={toggle}
              aria-expanded={isExpanded}
              aria-label={t(
                isExpanded
                  ? 'Свернуть гравюру Menschenalphabet'
                  : 'Увеличить гравюру Menschenalphabet',
                isExpanded
                  ? 'Collapse Menschenalphabet woodcut'
                  : 'Expand Menschenalphabet woodcut',
              )}
            >
              <img
                src="/media/menschenalphabet/spread.jpg"
                alt={t(
                  'Гравюра Петера Флётнера Das Menschenalphabet (1534) с буквами, сложенными из человеческих фигур',
                  'Peter Flötner’s woodcut Das Menschenalphabet (1534) depicting letters formed from human figures',
                )}
                className="editorial-case__spread-img"
                loading="lazy"
                draggable={false}
              />
            </button>
          )}
        </ExpandableMedia>
      </figure>

      <MediaCaption sourceKey="menschenalphabet" />

      {/* Interactive Menschenalphabet type tester with copyright */}
      <div className="editorial-case__full">
        <TypeTester
          fontName="Menschenalphabet"
          cssFontFamily="Title-Menschenalphabet"
          author={t('Петер Флётнер', 'Peter Flötner')}
          downloadUrl="/fonts/title/Menschenalphabet.otf"
          downloadFilename="Menschenalphabet.otf"
          defaultText="Menschenalphabet"
          defaultSize={88}
          defaultTracking={0}
          copyright="Menschenalphabet © 1997 Ingo Zimmermann. After Peter Flötner, 1534"
          placeholder="TYPE IN LATIN A–Z"
        />
      </div>
    </section>
  );
}
