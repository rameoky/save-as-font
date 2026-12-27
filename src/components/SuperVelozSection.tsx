import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { Book3D, type Book3DCoverConfig, type Book3DSpread } from './Book3D';
import { SuperVelozBuilder } from './SuperVelozBuilder';

interface SuperVelozSpreadDef {
  id: string;
  pageNumber: number;
  labelRu: string;
  labelEn: string;
  src: string;
}

// Exact 11 available spreads in real folio order; gaps between pageNumbers turn as ONE solid thick page-chunk!
const SUPER_VELOZ_SPREAD_DEFS: SuperVelozSpreadDef[] = [
  {
    id: 'sv-16',
    pageNumber: 16,
    labelRu: 'Стр. 16–17 · El Surrealismo',
    labelEn: 'pp. 16–17 · El Surrealismo',
    src: '/media/super-veloz/real_016.webp',
  },
  {
    id: 'sv-32',
    pageNumber: 32,
    labelRu: 'Стр. 32–33 · Tipografía Total',
    labelEn: 'pp. 32–33 · Tipografía Total',
    src: '/media/super-veloz/real_032.webp',
  },
  {
    id: 'sv-80',
    pageNumber: 80,
    labelRu: 'Стр. 80–81 · Publicidad / Antiguo',
    labelEn: 'pp. 80–81 · Publicidad / Antiguo',
    src: '/media/super-veloz/real_080.webp',
  },
  {
    id: 'sv-98',
    pageNumber: 98,
    labelRu: 'Стр. 98–99 · Erik / García / Bruguera',
    labelEn: 'pp. 98–99 · Erik / García / Bruguera',
    src: '/media/super-veloz/real_098.webp',
  },
  {
    id: 'sv-106',
    pageNumber: 106,
    labelRu: 'Стр. 106–107 · Abundancia (1947)',
    labelEn: 'pp. 106–107 · Abundancia (1947)',
    src: '/media/super-veloz/real_106.webp',
  },
  {
    id: 'sv-108',
    pageNumber: 108,
    labelRu: 'Стр. 108–109 · Motivos Principales',
    labelEn: 'pp. 108–109 · Motivos Principales',
    src: '/media/super-veloz/real_108.webp',
  },
  {
    id: 'sv-134',
    pageNumber: 134,
    labelRu: 'Стр. 134–135 · Goethe / Moda Selecta',
    labelEn: 'pp. 134–135 · Goethe / Moda Selecta',
    src: '/media/super-veloz/real_134.webp',
  },
  {
    id: 'sv-162',
    pageNumber: 162,
    labelRu: 'Стр. 162–163 · Photographie Publicitaire / Nuages',
    labelEn: 'pp. 162–163 · Photographie Publicitaire / Nuages',
    src: '/media/super-veloz/real_162.webp',
  },
  {
    id: 'sv-168',
    pageNumber: 168,
    labelRu: 'Стр. 168–169 · Алфавитные наборы',
    labelEn: 'pp. 168–169 · Alphabet specimens',
    src: '/media/super-veloz/real_168.webp',
  },
  {
    id: 'sv-234',
    pageNumber: 234,
    labelRu: 'Стр. 234–235 · ¡Dibujantes!',
    labelEn: 'pp. 234–235 · ¡Dibujantes!',
    src: '/media/super-veloz/real_234.webp',
  },
  {
    id: 'sv-280',
    pageNumber: 280,
    labelRu: 'Стр. 280–281 · Crónicas / Bocetos',
    labelEn: 'pp. 280–281 · Crónicas / Bocetos',
    src: '/media/super-veloz/real_280.webp',
  },
];

const PRELOAD_ALL = SUPER_VELOZ_SPREAD_DEFS.map((_, i) => i);

export function SuperVelozSection() {
  const { t } = useLanguage();

  const superVelozSpreads: Book3DSpread[] = useMemo(
    () =>
      SUPER_VELOZ_SPREAD_DEFS.map((s) => ({
        id: s.id,
        pageNumber: s.pageNumber,
        label: t(s.labelRu, s.labelEn),
        src: s.src,
      })),
    [t],
  );

  const superVelozCover: Book3DCoverConfig = useMemo(
    () => ({
      frontSrc: '/media/super-veloz/cover_front.webp?v=2',
      frontLabel: t('Передняя обложка · Super-Veloz', 'Front cover · Super-Veloz'),
      backSrc: '/media/super-veloz/cover_back.webp?v=2',
      backLabel: t('Задняя обложка · Super-Veloz', 'Back cover · Super-Veloz'),
      spineSrc: '/media/super-veloz/spine.webp?v=3',
      boardColor: [0.258, 0.49, 0.742],
      paperEdgeColor: [0.95, 0.94, 0.92],
    }),
    [t],
  );

  return (
    <section
      className="editorial-case-block"
      id="super-veloz"
      aria-labelledby="super-veloz-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1942</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="super-veloz-heading">
              Super-Veloz
            </h3>
            <p className="editorial-case__author">{t('Жоан Трошут', 'Joan Trochut')}</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    'В послевоенной Испании 1942 года у типографий острый дефицит ресурсов: покупать десятки акцидентных шрифтов слишком дорого. Барселонский типограф Жоан Трошут придумывает выход — SuperTipo Veloz («Быстрый супершрифт»), металлический конструктор из набора базовых элементов',
                    'In postwar Spain in 1942, print shops faced acute material shortages, making dozens of display typefaces far too expensive to buy. Barcelona typographer Joan Trochut devised a solution: SuperTipo Veloz (“Fast Supertype”), a metal modular construction kit built from a set of basic elements',
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'В кассе лежат отдельные детали: прямые и наклонные штрихи, полукруги, S-кривые, жирные, тонкие и полосатые сегменты. Как из LEGO, печатник собирает из них заголовок в любом стиле и заодно верстает из тех же кусков иллюстрации. В 2004 году систему оцифровали Андрю Балиус и внук автора Алекс Трошут. В Super-Veloz буква окончательно распадается на универсальные модули',
                    'The type case holds individual pieces: straight and diagonal strokes, semicircles, S-curves, and bold, light, and striped segments. Like LEGO bricks, a printer could assemble headlines in any style—and build illustrations out of the very same parts. In 2004, the system was digitized by Andreu Balius and the author’s grandson, Alex Trochut. With Super-Veloz, the letter finally breaks apart into universal modules',
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      <div className="editorial-case__book-col">
        <Book3D
          spreads={superVelozSpreads}
          cover={superVelozCover}
          initialCoverMode="front"
          initialSpread={0}
          spreadAspect={1.52}
          preloadIndices={PRELOAD_ALL}
          ariaLabel={t(
            'Интерактивная 3D-книга Super-Veloz (1942) Жоана Трошута',
            'Interactive 3D book Super-Veloz (1942) by Joan Trochut',
          )}
        />
      </div>

      <MediaCaption sourceKey="super-veloz" />

      <div className="editorial-case__full">
        <SuperVelozBuilder />
      </div>
    </section>
  );
}
