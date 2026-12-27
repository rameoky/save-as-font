import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { Book3D, type Book3DCoverConfig, type Book3DSpread } from './Book3D';
import {
  TypeTester,
  type TypeTesterAxis,
  type TypeTesterFeature,
} from './TypeTester';

export function LesOuvrieresSection() {
  const { t } = useLanguage();

  const spreads = useMemo<Book3DSpread[]>(
    () => [
      {
        id: 'ouvrieres-toc',
        pageNumber: 4,
        label: t('Содержание', 'Contents'),
        src: '/media/les-ouvrieres/spread_01.webp',
      },
      {
        id: 'ouvrieres-p28',
        pageNumber: 28,
        label: t('Стр. 28–29 · Early Summer', 'pp. 28–29 · Early Summer'),
        src: '/media/les-ouvrieres/spread_02.webp',
      },
      {
        id: 'ouvrieres-p100',
        pageNumber: 100,
        label: t('Стр. 100–101 · Body Garden', 'pp. 100–101 · Body Garden'),
        src: '/media/les-ouvrieres/spread_03.webp',
      },
      {
        id: 'ouvrieres-p118',
        pageNumber: 118,
        label: t('Стр. 118–119 · Gardening Instruction', 'pp. 118–119 · Gardening Instruction'),
        src: '/media/les-ouvrieres/spread_04.webp',
      },
    ],
    [t],
  );

  const preloadAll = useMemo(() => spreads.map((_, i) => i), [spreads]);

  const cover = useMemo<Book3DCoverConfig>(
    () => ({
      frontSrc: '/media/les-ouvrieres/cover_front.webp',
      frontLabel: t(
        'Передняя обложка · Testing Grounds / Seeding Words',
        'Front cover · Testing Grounds / Seeding Words',
      ),
      backSrc: '/media/les-ouvrieres/cover_back.webp',
      backLabel: t(
        'Задняя обложка · Testing Grounds / Seeding Words',
        'Back cover · Testing Grounds / Seeding Words',
      ),
      spineSrc: '/media/les-ouvrieres/spine.webp',
      boardColor: [0.94, 0.94, 0.93],
      paperEdgeColor: [0.95, 0.95, 0.93],
    }),
    [t],
  );

  const axes = useMemo<TypeTesterAxis[]>(
    () => [
      {
        tag: 'FRMT',
        label: t('Муравейник', 'Ant Colony'),
        min: 100,
        max: 900,
        step: 1,
        defaultValue: 100,
      },
      {
        tag: 'wght',
        label: t('Насыщенность', 'Weight'),
        min: 100,
        max: 900,
        step: 1,
        defaultValue: 400,
      },
    ],
    [t],
  );

  const features = useMemo<TypeTesterFeature[]>(
    () => [
      { id: 'liga', label: t('Лигатуры', 'Ligatures'), featureTag: 'liga', defaultEnabled: true },
      {
        id: 'dlig',
        label: t('Дискретные лигатуры', 'Discretionary ligatures'),
        featureTag: 'dlig',
        defaultEnabled: false,
      },
    ],
    [t],
  );

  return (
    <section
      className="editorial-case-block"
      id="ouvrieres"
      aria-labelledby="ouvrieres-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2024</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="ouvrieres-heading">
              Les Ouvrières
            </h3>
            <p className="editorial-case__author">{t('Лор Азизи', 'Laure Azizi')}</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    <>
                      Второй открытый вариативный шрифт <strong>Velvetyne</strong> в этой главе —{' '}
                      <strong>Les Ouvrières</strong> («Рабочие муравьи») Лор Азизи
                    </>,
                    <>
                      The second open-source variable typeface from <strong>Velvetyne</strong> in
                      this chapter is <strong>Les Ouvrières</strong> (“Worker Ants”) by Laure Azizi
                    </>,
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'Каждый знак составлен из десятков крошечных фигурок муравьёв. Две оси — FRMT (100–900, от французского fourmilière, «муравейник») и wght (100–900) — управляют поведением колонии: муравьи уплотняют контур буквы или рассыпаются по странице живыми цепочками, как в содержании книги на разворотах проекта',
                    'Each character is assembled from dozens of tiny ant figures. Two axes — FRMT (100–900, from the French fourmilière, “anthill”) and wght (100–900) — govern the colony’s behavior: the ants pack tightly into the letter’s contour or scatter across the page in living chains, just as they do in the table of contents shown in the project spreads',
                  )}
                </p>
              </div>

      <MediaCaption sourceKey="ouvrieres" />
            </div>
          </div>
        </header>
      </div>

      {/* Interactive 3D book: Testing Grounds / Seeding Words */}
      <div className="editorial-case__book-col">
        <Book3D
          spreads={spreads}
          cover={cover}
          initialCoverMode="front"
          initialSpread={0}
          spreadAspect={1400 / 954}
          preloadIndices={preloadAll}
          ariaLabel={t(
            'Интерактивная 3D-книга Testing Grounds / Seeding Words с использованием шрифта Les Ouvrières (2024)',
            'Interactive 3D book Testing Grounds / Seeding Words set in Les Ouvrières (2024)',
          )}
        />
      </div>

      {/* Interactive OFL variable-axis TypeTester */}
      <div className="editorial-case__full">
        <TypeTester
          fontName="Les Ouvrières"
          cssFontFamily="Title-OuvrieresGX"
          author={t('Лор Азизи', 'Laure Azizi')}
          downloadUrl="/fonts/title/OuvrieresGX.ttf"
          downloadFilename="OuvrieresGX.ttf"
          defaultText="5 16 26 Les Ouvrières"
          defaultSize={84}
          defaultTracking={0}
          axes={axes}
          features={features}
          copyright="Les Ouvrières © 2024 Laure Azizi"
          placeholder={t('Наберите цифры или латиницу…', 'Type digits or Latin letters…')}
        />
      </div>
    </section>
  );
}
