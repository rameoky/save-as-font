import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { SpreadGallery, type SpreadGalleryItem } from './SpreadGallery';
import { TypeTester } from './TypeTester';

export function VeneziaSection() {
  const { t } = useLanguage();

  const posters = useMemo<SpreadGalleryItem[]>(
    () => [
      {
        id: 'venezia-poster-01',
        src: '/media/venezia/poster_01.webp',
        alt: t(
          'Плакат Venezia — Tourists Go Home With a Font (оранжевый, заглавный набор)',
          'Venezia poster — Tourists Go Home With a Font (orange, uppercase setting)',
        ),
        fit: 'contain',
        bgColor: '#e24614',
      },
      {
        id: 'venezia-poster-02',
        src: '/media/venezia/poster_02.webp',
        alt: t(
          'Плакат Venezia — вертикальная модульная композиция с крупными знаками шрифта',
          'Venezia poster — vertical modular composition with oversized glyphs',
        ),
        fit: 'contain',
        bgColor: '#8c695b',
      },
      {
        id: 'venezia-poster-03',
        src: '/media/venezia/poster_03.webp',
        alt: t(
          'Плакат Venezia — сетка алфавита, гондола и полоса уличных объектов Венеции',
          'Venezia poster — alphabet grid, gondola, and strip of Venetian street objects',
        ),
        fit: 'contain',
        bgColor: '#27bd7a',
      },
    ],
    [t],
  );

  return (
    <section
      className="editorial-case-block"
      id="venezia"
      aria-labelledby="venezia-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2026</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="venezia-heading">
              Venezia
            </h3>
            <p className="editorial-case__author">Vanök Regular</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    <>
                      В июне 2026 года дизайн-платформа <strong>käik</strong> выпустила бесплатный
                      модульный шрифт <strong>Venezia</strong> со слоганом{' '}
                      <strong>Tourists Go Home With a Font</strong> — сувенир из города, собранный
                      самими путешественниками
                    </>,
                    <>
                      In June 2026, the design platform <strong>käik</strong> released the free
                      modular typeface <strong>Venezia</strong> under the slogan{' '}
                      <strong>Tourists Go Home With a Font</strong> — a souvenir from the city
                      gathered by travelers themselves
                    </>,
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    <>
                      Вместо открыток и магнитов авторы упаковали уличные силуэты в файл .otf:
                      каменная арка превратилась в N, кованая оконная решётка — в K, цепь с замком —
                      в Y, уличный фонарь — в W. Спустя пять веков после{' '}
                      <strong>Lettres Fantastiques</strong> Жоффруа Тори городской предмет снова
                      становится буквой, но теперь в модульной векторной системе
                    </>,
                    <>
                      Instead of postcards and magnets, the authors packed street silhouettes into
                      an .otf file: a stone arch became N, a wrought-iron window grille became K, a
                      locked chain became Y, a streetlamp became W. Five centuries after Geoffroy
                      Tory’s <strong>Lettres Fantastiques</strong>, an urban object becomes a letter
                      again — now inside a modular vector system
                    </>,
                  )}
                </p>
              </div>

      <MediaCaption sourceKey="venezia" />
            </div>
          </div>
        </header>
      </div>

      {/* Interactive poster gallery */}
      <figure className="editorial-case__spread">
        <SpreadGallery items={posters} aspectRatio={1250 / 1667} />
      </figure>

      {/* Live uppercase TypeTester with free .otf download */}
      <div className="editorial-case__full">
        <TypeTester
          fontName="Venezia"
          cssFontFamily="Title-Venice"
          author="Vanök Regular"
          downloadUrl="/fonts/title/Venice.otf"
          downloadFilename="Venice.otf"
          textTransform="uppercase"
          stageLineHeight={1.45}
          stagePaddingBlock="clamp(20px, 2.8vw, 36px)"
          defaultText="VENEZIA"
          defaultSize={88}
          defaultTracking={0}
          placeholder={t('Наберите текст латиницей (A–Z)…', 'Type Latin letters (A–Z)…')}
          copyright="Venezia © 2026 Vanök Regular"
        />
      </div>
    </section>
  );
}
