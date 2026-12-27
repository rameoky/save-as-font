import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { SpreadGallery, type SpreadGalleryItem } from './SpreadGallery';
import { TypeTester, type TypeTesterFeature } from './TypeTester';

export function BerlinSection() {
  const { t } = useLanguage();

  const posters = useMemo<SpreadGalleryItem[]>(
    () => [
      {
        id: 'berlin-poster-01',
        src: '/media/berlin/poster_01.webp',
        alt: t(
          'Постер серии Berlin Font — оттиск и композиция из 26 букв берлинского алфавита',
          'Berlin Font series poster — imprint and composition of 26 Berlin alphabet glyphs',
        ),
        fit: 'contain',
        bgColor: '#d4ee00',
      },
      {
        id: 'berlin-poster-02',
        src: '/media/berlin/poster_02.webp',
        alt: t(
          'Постер серии Berlin Font — бриф Käik Berlin Walkphabet',
          'Berlin Font series poster — Käik Berlin Walkphabet brief',
        ),
        fit: 'contain',
        bgColor: '#d4ee00',
      },
      {
        id: 'berlin-poster-03',
        src: '/media/berlin/poster_03.webp',
        alt: t(
          'Постер Käik Berlin Walkphabet Poster с кроссвордом берлинских слов',
          'Käik Berlin Walkphabet Poster featuring a crossword of Berlin words',
        ),
        fit: 'contain',
        bgColor: '#e6e6e6',
      },
    ],
    [t],
  );

  const features = useMemo<TypeTesterFeature[]>(
    () => [{ id: 'ss01', label: t('Альтернатива A', 'Alternate A'), featureTag: 'ss01' }],
    [t],
  );

  return (
    <section
      className="editorial-case-block"
      id="berlin"
      aria-labelledby="berlin-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2026</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="berlin-heading">
              Berlin Font
            </h3>
            <p className="editorial-case__author">Vanök Regular</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    <>
                      Через четыре месяца после Венеции, в октябре 2026 года, платформа{' '}
                      <strong>käik</strong> применила тот же метод к совсем другому городу — Берлину
                    </>,
                    <>
                      Four months after Venice, in October 2026, the platform <strong>käik</strong>{' '}
                      applied the same method to a completely different city — Berlin
                    </>,
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    <>
                      Световые блоки часов <strong>Mengenlehreuhr</strong> складываются в B, силуэт
                      телебашни <strong>Fernsehturm</strong> вытягивается в высокую I, очертания
                      красной пожарной машины дают G, перечёркнутый дорожный знак — X, пара
                      самокатов — U, а велосипедное колесо замыкается в Q. Спустя 636 лет после
                      пергамента де Грасси и 253 года после дворцов Штейнгрубера спираль замыкается:
                      города и предметы вокруг нас снова превращаются в алфавит — теперь в один клик
                    </>,
                    <>
                      The light blocks of the <strong>Mengenlehreuhr</strong> clock stack into B,
                      the silhouette of the <strong>Fernsehturm</strong> stretches into a tall I,
                      the outline of a red fire engine yields G, a barred traffic sign becomes X, a
                      pair of scooters forms U, and a bicycle wheel closes into Q. Some 636 years
                      after de Grassi’s parchment and 253 years after Steingruber’s palaces, the
                      spiral closes: the cities and objects around us turn back into an alphabet —
                      now in a single click
                    </>,
                  )}
                </p>
              </div>

      <MediaCaption sourceKey="berlin" />
            </div>
          </div>
        </header>
      </div>

      {/* Interactive series poster gallery */}
      <figure className="editorial-case__spread">
        <SpreadGallery items={posters} aspectRatio={3 / 4} />
      </figure>

      {/* Live uppercase TypeTester with ss01 alternate & free .otf download */}
      <div className="editorial-case__full">
        <TypeTester
          fontName="Berlin Font"
          cssFontFamily="Title-KaikBerlin"
          author="Vanök Regular"
          downloadUrl="/fonts/title/KaikBerlin-Regular.otf"
          downloadFilename="KaikBerlin-Regular.otf"
          textTransform="uppercase"
          stageLineHeight={1.85}
          stagePaddingBlock="clamp(28px, 3.6vw, 48px)"
          stageInputPaddingTop="0.58em"
          stageInputPaddingBottom="0.48em"
          features={features}
          defaultText="BERLIN"
          defaultSize={88}
          defaultTracking={0.02}
          placeholder={t(
            'Наберите текст латиницей (A–Z, Ä Ö Ü)…',
            'Type Latin letters (A–Z, Ä Ö Ü)…',
          )}
          copyright="Berlin Font © 2026 Vanök Regular"
        />
      </div>
    </section>
  );
}
