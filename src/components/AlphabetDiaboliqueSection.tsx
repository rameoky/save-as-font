import { MediaCaption } from './MediaCaption';
import { ExpandableMedia } from './ExpandableMedia';
import { TypeTester } from './TypeTester';
import { useLanguage } from '../i18n/LanguageContext';

export function AlphabetDiaboliqueSection() {
  const { t } = useLanguage();
  return (
    <section
      className="editorial-case-block"
      id="alphabet-diabolique"
      aria-labelledby="alphabet-diabolique-heading"
    >
      {/* Header aligned to right case column */}
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1835</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="alphabet-diabolique-heading">
              Alphabet Diabolique
            </h3>
            <p className="editorial-case__author">{t('Жан Мидоль', 'Jean Midolle')}</p>
            <div className="editorial-case__body">
              <p className="editorial-copy">
                {t(
                  <>
                    К 1830-м годам в типографику приходит литография — печать с камня. Художник
                    рисует по камню жирным карандашом почти так же свободно, как на бумаге.
                    Страсбургский каллиграф Жан Мидоль в своём альбоме{' '}
                    <strong>Écritures Modernes</strong> (литография Эмиля Симона-сына) пользуется
                    этой свободой
                  </>,
                  <>
                    By the 1830s, lithography — printing from stone — had entered typography,
                    letting artists draw with greasy crayon almost as freely as on paper. In his
                    album <strong>Écritures Modernes</strong> (lithography by Émile Simon Jr.),
                    Strasbourg calligrapher Jean Midolle took full advantage of that freedom
                  </>,
                )}
              </p>
            </div>
          </div>
        </header>
      </div>

      {/* Lithograph plate with smooth in-flow full-width expansion */}
      <figure className="editorial-case__spread">
        <ExpandableMedia aspectRatio={1800 / 1208}>
          {({ isExpanded, toggle }) => (
            <button
              type="button"
              className={`expandable-media__img-btn${isExpanded ? ' is-expanded' : ''}`}
              onClick={toggle}
              aria-expanded={isExpanded}
              aria-label={t(
                isExpanded
                  ? 'Свернуть литографию Alphabet Diabolique'
                  : 'Увеличить литографию Alphabet Diabolique',
                isExpanded
                  ? 'Collapse Alphabet Diabolique lithograph'
                  : 'Expand Alphabet Diabolique lithograph',
              )}
            >
              <img
                src="/media/alphabet-diabolique/plate.webp"
                alt={t(
                  'Литография Жана Мидоля Alphabet Diabolique (Pl. 40, 1835) из альбома Écritures Modernes',
                  'Jean Midolle’s lithograph Alphabet Diabolique (Pl. 40, 1835) from the album Écritures Modernes',
                )}
                className="editorial-case__spread-img"
                loading="lazy"
                draggable={false}
              />
            </button>
          )}
        </ExpandableMedia>
      </figure>

      <MediaCaption sourceKey="alphabet-diabolique" />

      {/* Follow-up paragraph aligned to editorial text column */}
      <div className="editorial-case__followup">
        <p className="editorial-copy">
          {t(
            <>
              На листе <strong>Pl. 40</strong> весь алфавит от <strong>A</strong> до{' '}
              <strong>Z</strong> собран из чёрных силуэтов чертей, драконов, летучих мышей и рогатой
              нечисти. Под последней строкой тянется бледно-серый фриз с шабашем на мётлах и двумя
              морскими змеями. Все фигуры держат чёткий и легко читаемый контур прописных букв
            </>,
            <>
              On plate <strong>Pl. 40</strong>, the entire alphabet from <strong>A</strong> to{' '}
              <strong>Z</strong> is assembled from black silhouettes of devils, dragons, bats, and
              horned fiends. Beneath the final line stretches a pale gray frieze of a broomstick
              sabbat and two sea serpents. Every figure still holds a crisp, instantly readable
              capital-letter contour
            </>,
          )}
        </p>
      </div>

      {/* Interactive Alphabet Diabolique type tester */}
      <div className="editorial-case__full">
        <TypeTester
          fontName="Alphabet Diabolique"
          cssFontFamily="Title-AlphabetDiabolique"
          author={t('Жан Мидоль', 'Jean Midolle')}
          downloadUrl="/fonts/title/AlphabetDiabolique.otf"
          downloadFilename="AlphabetDiabolique.otf"
          defaultText="ALPHABET DIABOLIQUE"
          defaultSize={68}
          copyright={t(
            'Alphabet Diabolique, по гравюрам Жана Мидоля, 1834',
            'Alphabet Diabolique, after engravings by Jean Midolle, 1834',
          )}
          defaultTracking={0}
          placeholder="TYPE IN LATIN A–Z"
        />
      </div>
    </section>
  );
}
