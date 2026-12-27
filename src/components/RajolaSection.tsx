import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { SpreadGallery, type SpreadGalleryItem } from './SpreadGallery';

export function RajolaSection() {
  const { t } = useLanguage();

  const gallery = useMemo<SpreadGalleryItem[]>(
    () => [
      {
        id: 'rajola-cafe',
        src: '/media/rajola/01_cafe.webp',
        alt: t(
          'Шестигранная напольная плитка в кафе и плакат шрифта Rajola® — FOUNTAIN / CAFÉ',
          'Hexagonal café floor tile and Rajola® type poster — FOUNTAIN / CAFÉ',
        ),
        fit: 'contain',
        bgColor: '#ffffff',
      },
      {
        id: 'rajola-specimen',
        src: '/media/rajola/02_specimen.webp',
        alt: t(
          'Спесимен полного набора знаков Rajola Plena',
          'Full character set specimen of Rajola Plena',
        ),
        fit: 'contain',
        bgColor: '#ffffff',
      },
      {
        id: 'rajola-cities',
        src: '/media/rajola/03_cities.webp',
        alt: t(
          'Контрастный плакат Rajola® со сплошной и трафаретной версиями шрифта',
          'High-contrast Rajola® poster showing solid and stencil cuts',
        ),
        fit: 'contain',
        bgColor: '#000000',
      },
      {
        id: 'rajola-mediterrani',
        src: '/media/rajola/04_mediterrani.webp',
        alt: t(
          'Редакционный коллаж MEDITERRANI со шрифтом Rajola®',
          'Editorial collage MEDITERRANI set in Rajola®',
        ),
        fit: 'contain',
        bgColor: '#ffffff',
      },
      {
        id: 'rajola-amalfi',
        src: '/media/rajola/05_amalfi.webp',
        alt: t(
          'Архитектурный постер AMALFI со шрифтом Rajola®',
          'Architectural poster AMALFI set in Rajola®',
        ),
        fit: 'contain',
        bgColor: '#ffffff',
      },
      {
        id: 'rajola-palmeras',
        src: '/media/rajola/06_palmeras.webp',
        alt: t(
          'Постер PALMERAS с трафаретным начертанием Rajola®',
          'PALMERAS poster set in the stencil cut of Rajola®',
        ),
        fit: 'contain',
        bgColor: '#ffffff',
      },
      {
        id: 'rajola-ceramica',
        src: '/media/rajola/07_ceramica.webp',
        alt: t(
          'Постер CERÁMICA с набором Rajola®',
          'CERÁMICA poster set in Rajola®',
        ),
        fit: 'contain',
        bgColor: '#ffffff',
      },
    ],
    [t],
  );

  return (
    <section
      className="editorial-case-block"
      id="rajola"
      aria-labelledby="rajola-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2024</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="rajola-heading">
              Rajola®
            </h3>
            <p className="editorial-case__author">ErrorErrorStudio</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    <>
                      Студия <strong>ErrorErrorStudio</strong> взяла за основу привычный элемент
                      испанских улиц и интерьеров — шестигранную напольную плитку{' '}
                      <strong>rajola</strong>
                    </>,
                    <>
                      <strong>ErrorErrorStudio</strong> based the typeface on a familiar fixture of
                      Spanish streets and interiors — the hexagonal floor tile known as{' '}
                      <strong>rajola</strong>
                    </>,
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'Углы, стыки и узкие зазоры между плитками напрямую задают форму каждого знака в сплошной и трафаретной версиях. Вслед за дворцами Штейнгрубера (1773) и чугуном Гимара (1900) городская поверхность снова становится готовой шрифтовой сеткой',
                    'The angles, joints, and narrow grout gaps between tiles directly define the shape of every glyph in both solid and stencil versions. Following Steingruber’s palaces (1773) and Guimard’s cast iron (1900), an urban surface once again becomes a ready-made typographic grid',
                  )}
                </p>
              </div>

      <MediaCaption sourceKey="rajola" />
            </div>
          </div>
        </header>
      </div>

      <figure className="editorial-case__spread">
        <SpreadGallery items={gallery} aspectRatio={3 / 4} />
      </figure>
    </section>
  );
}
