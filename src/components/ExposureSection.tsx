import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { Book3D, type Book3DCoverConfig, type Book3DSpread } from './Book3D';
import { TypeTester, type TypeTesterAxis, type TypeTesterCut } from './TypeTester';

const EXPOSURE_CUTS: TypeTesterCut[] = [
  { id: 'roman', label: 'Roman', cssFontFamily: 'Title-ExposureVAR', fontStyle: 'normal' },
  { id: 'italic', label: 'Italic', cssFontFamily: 'Title-ExposureItalicVAR', fontStyle: 'italic' },
];

export function ExposureSection() {
  const { t } = useLanguage();

  const spreads = useMemo<Book3DSpread[]>(
    () => [
      {
        id: 'exp-006',
        pageNumber: 6,
        label: t('Стр. 6–7 · Contents', 'pp. 6–7 · Contents'),
        src: '/media/exposure/spread_006.webp',
      },
      {
        id: 'exp-022',
        pageNumber: 22,
        label: t('Стр. 22–23 · Garrett Bradley', 'pp. 22–23 · Garrett Bradley'),
        src: '/media/exposure/spread_022.webp',
      },
      {
        id: 'exp-034',
        pageNumber: 34,
        label: t('Стр. 34–35 · Intention: Future / Past', 'pp. 34–35 · Intention: Future / Past'),
        src: '/media/exposure/spread_034.webp',
      },
      {
        id: 'exp-042',
        pageNumber: 42,
        label: t('Стр. 42–43 · We Are All Filmmakers', 'pp. 42–43 · We Are All Filmmakers'),
        src: '/media/exposure/spread_042.webp',
      },
      {
        id: 'exp-098',
        pageNumber: 98,
        label: t(
          'Стр. 98–99 · Homesick for Another World',
          'pp. 98–99 · Homesick for Another World',
        ),
        src: '/media/exposure/spread_098.webp',
      },
      {
        id: 'exp-122',
        pageNumber: 122,
        label: t('Стр. 122–123 · So Young Shelly Yo', 'pp. 122–123 · So Young Shelly Yo'),
        src: '/media/exposure/spread_122.webp',
      },
      {
        id: 'exp-222',
        pageNumber: 222,
        label: t('Стр. 222–223 · La Bachata de Biónico', 'pp. 222–223 · La Bachata de Biónico'),
        src: '/media/exposure/spread_222.webp',
      },
      {
        id: 'exp-246',
        pageNumber: 246,
        label: t('Стр. 246–247 · Mad Bills to Pay', 'pp. 246–247 · Mad Bills to Pay'),
        src: '/media/exposure/spread_246.webp',
      },
      {
        id: 'exp-272',
        pageNumber: 272,
        label: t('Стр. 272–273 · The Epic Banal', 'pp. 272–273 · The Epic Banal'),
        src: '/media/exposure/spread_272.webp',
      },
    ],
    [t],
  );

  const preloadAll = useMemo(() => spreads.map((_, i) => i), [spreads]);

  const cover = useMemo<Book3DCoverConfig>(
    () => ({
      frontSrc: '/media/exposure/cover_front.webp',
      frontLabel: t(
        'Передняя обложка · homesickness 02',
        'Front cover · homesickness 02',
      ),
      backSrc: '/media/exposure/cover_back.webp',
      backLabel: t(
        'Задняя обложка · homesickness 02',
        'Back cover · homesickness 02',
      ),
      spineSrc: '/media/exposure/spine.webp',
      boardColor: [0.647, 0.63, 0.665],
      paperEdgeColor: [0.92, 0.91, 0.89],
    }),
    [t],
  );

  const axes = useMemo<TypeTesterAxis[]>(
    () => [
      {
        tag: 'EXPO',
        label: t('Экспозиция', 'Exposure'),
        min: -100,
        max: 100,
        step: 1,
        defaultValue: 0,
      },
    ],
    [t],
  );

  return (
    <section
      className="editorial-case-block"
      id="exposure"
      aria-labelledby="exposure-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2022</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="exposure-heading">
              Exposure
            </h3>
            <p className="editorial-case__author">
              {t('Федерико Парра Барриос', 'Federico Parra Barrios')}
            </p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    <>
                      В <strong>Exposure</strong> Федерико Парра Барриос заменил привычную шкалу
                      насыщенности на ось фотографического света EXPO от -100 до +100
                    </>,
                    <>
                      In <strong>Exposure</strong>, Federico Parra Barrios replaced the usual weight
                      scale with the photographic light axis EXPO, running from -100 to +100
                    </>,
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'На нуле это спокойная классическая антиква. Уходишь в минус (недодержка) — контуры расплываются, скругляются и слипаются в тяжёлую чёрную массу. Выкручиваешь в плюс (пересвет) — яркий свет съедает тонкие штрихи и стыки и оставляет разорванный трафарет. Физика тёмной комнаты и фотоплёнки воссоздана внутри векторного шрифта',
                    'At zero, it is a calm, classical serif. Pull it into the minus (underexposure), and the contours bleed, round off, and fuse into a heavy black mass. Push it into the plus (overexposure), and bright light eats away thin strokes and joints, leaving a fractured stencil behind. Darkroom and film physics recreated inside a vector font',
                  )}
                </p>
              </div>

      <MediaCaption sourceKey="exposure" />
            </div>
          </div>
        </header>
      </div>

      {/* Interactive 3D book: homesickness 02 using Exposure */}
      <div className="editorial-case__book-col">
        <Book3D
          spreads={spreads}
          cover={cover}
          initialCoverMode="front"
          initialSpread={0}
          spreadAspect={1.6}
          preloadIndices={preloadAll}
          ariaLabel={t(
            'Интерактивная 3D-книга homesickness 02 с использованием шрифта Exposure (2022)',
            'Interactive 3D book homesickness 02 set in Exposure (2022)',
          )}
        />
      </div>

      {/* Interactive variable-axis Exposure type tester (trial font, no download) */}
      <div className="editorial-case__full">
        <TypeTester
          fontName="Exposure"
          cssFontFamily="Title-ExposureVAR"
          author={t('Федерико Парра Барриос', 'Federico Parra Barrios')}
          hideDownload
          cuts={EXPOSURE_CUTS}
          axes={axes}
          defaultText="Exposure of Light"
          defaultSize={92}
          defaultTracking={0}
          placeholder={t('Наберите текст латиницей…', 'Type something…')}
          copyright="Exposure © 2022 Federico Parra Barrios"
        />
      </div>
    </section>
  );
}
