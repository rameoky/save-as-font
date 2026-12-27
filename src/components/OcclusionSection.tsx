import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { OcclusionTimeline } from './OcclusionTimeline';
import { SpreadGallery, type SpreadGalleryItem } from './SpreadGallery';
import { TypeTester, type TypeTesterCut } from './TypeTester';

export function OcclusionSection() {
  const { t } = useLanguage();

  const gallery = useMemo<SpreadGalleryItem[]>(
    () => [
      {
        id: 'trunk-alphabet',
        src: '/media/occlusion/gallery/trunk-alphabet.jpg',
        alt: t(
          'Ствол живого бука в лесу с вырезанным алфавитом Occlusion Grotesque',
          'Living beech tree trunk in the forest with the Occlusion Grotesque alphabet carved into it',
        ),
      },
      {
        id: 'stencil-rig',
        src: '/media/occlusion/gallery/stencil-rig.jpg',
        alt: t(
          'Прозрачная измерительная рамка на стволе бука для ежегодной фотосъёмки букв',
          'Transparent measurement frame on the beech trunk used to photograph the letters each year',
        ),
      },
    ],
    [t],
  );

  const cuts = useMemo<TypeTesterCut[]>(
    () => [
      {
        id: 'year-0',
        label: t('Год 0', 'Year 0'),
        cssFontFamily: 'Title-OcclusionY0',
        downloadUrl: '/fonts/title/OcclusionGrotesque-Year0.ttf',
        downloadFilename: 'OcclusionGrotesque-Year0.ttf',
      },
      {
        id: 'year-1',
        label: t('Год 1', 'Year 1'),
        cssFontFamily: 'Title-OcclusionY1',
        downloadUrl: '/fonts/title/OcclusionGrotesque-Year1.ttf',
        downloadFilename: 'OcclusionGrotesque-Year1.ttf',
      },
      {
        id: 'year-2',
        label: t('Год 2', 'Year 2'),
        cssFontFamily: 'Title-OcclusionY2',
        downloadUrl: '/fonts/title/OcclusionGrotesque-Year2.ttf',
        downloadFilename: 'OcclusionGrotesque-Year2.ttf',
      },
      {
        id: 'year-3',
        label: t('Год 3', 'Year 3'),
        cssFontFamily: 'Title-OcclusionY3',
        downloadUrl: '/fonts/title/OcclusionGrotesque-Year3.ttf',
        downloadFilename: 'OcclusionGrotesque-Year3.ttf',
      },
      {
        id: 'year-4',
        label: t('Год 4', 'Year 4'),
        cssFontFamily: 'Title-OcclusionY4',
        downloadUrl: '/fonts/title/OcclusionGrotesque-Year4.ttf',
        downloadFilename: 'OcclusionGrotesque-Year4.ttf',
      },
    ],
    [t],
  );

  return (
    <section
      className="editorial-case-block"
      id="occlusion"
      aria-labelledby="occlusion-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2015</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="occlusion-heading">
              Occlusion Grotesque
            </h3>
            <p className="editorial-case__author">{t('Бьёрн Карманн', 'Bjørn Karmann')}</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    'Датский дизайнер Бьёрн Карманн вырезал буквы на стволе живого бука в лесу и оставил их там на несколько лет',
                    'Danish designer Bjørn Karmann carved letters into the trunk of a living beech tree in a forest and left them there for several years',
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'Дерево залечивает порезы с помощью окклюзии: кора постепенно наплывает на края выреза, утолщает штрихи и сжимает внутренние просветы. Каждый год Карманн фотографировал ствол и переводил изменившиеся буквы в новое начертание',
                    'Trees heal incisions through occlusion: bark gradually rolls over the carved edges, thickening strokes and closing inner counters. Each year, Karmann photographed the trunk and turned the transformed letters into a new cut',
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      {/* 1. Forest process photos first */}
      <figure className="editorial-case__spread">
        <SpreadGallery items={gallery} aspectRatio={1360 / 1900} />
      </figure>

      {/* 2. Discrete bark-and-glyph year timeline */}
      <div className="editorial-case__full">
        <OcclusionTimeline />
      </div>

      <MediaCaption sourceKey="occlusion" />

      {/* 3. Multi-year TypeTester */}
      <div className="editorial-case__full">
        <TypeTester
          fontName="Occlusion Grotesque"
          cssFontFamily="Title-OcclusionY2"
          author={t('Бьёрн Карманн', 'Bjørn Karmann')}
          downloadUrl="/fonts/title/OcclusionGrotesque-Year2.ttf"
          downloadFilename="OcclusionGrotesque-Year2.ttf"
          defaultText="occlusion grotesque"
          defaultSize={92}
          defaultTracking={0}
          textTransform="lowercase"
          cuts={cuts}
          defaultCutIndex={2}
          copyright="Occlusion Grotesque © 2020 Bjørn Karmann"
          placeholder="type in latin a–z"
        />
      </div>
    </section>
  );
}
