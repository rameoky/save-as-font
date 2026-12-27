import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { Book3D, type Book3DCoverConfig, type Book3DSpread } from './Book3D';
import { TypeTester, type TypeTesterAxis } from './TypeTester';

export function FungalSection() {
  const { t } = useLanguage();

  const spreads = useMemo<Book3DSpread[]>(
    () => [
      {
        id: 'fungal-01',
        label: t('Разворот 1 · Structure', 'Spread 1 · Structure'),
        src: '/media/fungal/spread_01.webp',
      },
      {
        id: 'fungal-02',
        label: t('Разворот 2 · Cell wall', 'Spread 2 · Cell wall'),
        src: '/media/fungal/spread_02.webp',
      },
      {
        id: 'fungal-03',
        label: t('Разворот 3 · Chitin', 'Spread 3 · Chitin'),
        src: '/media/fungal/spread_03.webp',
      },
    ],
    [t],
  );

  const cover = useMemo<Book3DCoverConfig>(
    () => ({
      frontSrc: '/media/fungal/cover_front.webp',
      frontLabel: t(
        'Передняя обложка · Fungal (Hato Press)',
        'Front cover · Fungal (Hato Press)',
      ),
      backSrc: '/media/fungal/cover_back.webp',
      backLabel: t(
        'Задняя обложка · Fungal (Hato Press)',
        'Back cover · Fungal (Hato Press)',
      ),
      spineSrc: '/media/fungal/spine.webp',
      binding: 'brochure',
      boardColor: [0.91, 0.92, 0.90],
      paperEdgeColor: [0.94, 0.95, 0.93],
    }),
    [t],
  );

  const axes = useMemo<TypeTesterAxis[]>(
    () => [
      { tag: 'grow', label: t('Рост', 'Growth'), min: 0, max: 1000, step: 1, defaultValue: 500 },
      { tag: 'THCK', label: t('Толщина', 'Thickness'), min: 0, max: 1000, step: 1, defaultValue: 500 },
    ],
    [t],
  );

  return (
    <>
      {/* Editorial bridge between Chapter 3 and Chapter 4 */}
      <div className="editorial-bridge">
        <div className="editorial-bridge__content">
          <p className="editorial-copy">
            {t(
              'В 2020-е вариативные оси становятся повседневным инструментом: вместо обычной жирности и ширины дизайнеры вешают на ползунки рост грибницы, выдержку света, эквалайзер голоса, рой муравьёв и девять пэдов барабанной установки. А к 2026 году история замыкает 600-летний круг и снова возвращается к человеческому телу и объектам на улице',
              'In the 2020s, variable axes become an everyday tool: instead of ordinary weight and width, designers map sliders to mycelium growth, light exposure, voice equalization, a colony of ants, and nine pads of a drum kit. By 2026, the story closes a 600-year circle and returns once again to the human body and objects in the street',
            )}
          </p>
        </div>
      </div>

      {/* Глава 4 + первый кейс: Fungal */}
      <section className="editorial-chapter" id="chapter-4" aria-labelledby="chapter-4-heading">
        <div className="editorial-chapter__intro">
          <p className="editorial-year-range" aria-label="2022 — 2026">
            <span>2022</span>
            <span>2026</span>
          </p>

          <div>
            <p className="editorial-eyebrow">{t('глава 4', 'chapter 4')}</p>
            <h2 className="editorial-heading" id="chapter-4-heading">
              {t('Круг замкнулся', 'Full circle')}
            </h2>
          </div>
        </div>

        <article
          className="editorial-case__header-wrap"
          id="fungal"
          aria-labelledby="fungal-heading"
        >
          <header className="editorial-case__header">
            <p className="editorial-case__year">2022</p>
            <div className="editorial-case__meta">
              <h3 className="editorial-case__title" id="fungal-heading">
                Fungal
              </h3>
              <p className="editorial-case__author">
                {t('Рафаэль Бастид, Жереми Ланд', 'Raphaël Bastide, Jérémy Landes')}
              </p>
              <div className="editorial-case__body">
                <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                  <p className="editorial-copy">
                    {t(
                      <>
                        Парижская студия <strong>Velvetyne</strong> выпустила <strong>Fungal</strong>{' '}
                        под открытой лицензией OFL — его может скачать и подключить в браузере кто угодно
                      </>,
                      <>
                        Parisian collective <strong>Velvetyne</strong> released <strong>Fungal</strong>{' '}
                        under the open OFL license — anyone can download it and load it straight in the
                        browser
                      </>,
                    )}
                  </p>
                  <p className="editorial-copy">
                    {t(
                      'Внутри файла две вариативные оси: grow (0–1000) и THCK (0–1000). На нуле буквы держат строгий контур, а по мере движения ползунка по краям прорастают и сплетаются мягкие нити мицелия. Биологический рост окончательно упаковался в стандартный файл .ttf',
                      'Inside the file are two variable axes: grow (0–1000) and THCK (0–1000). At zero, the letters hold a crisp outline; as you move the slider, soft mycelium filaments sprout and intertwine along the edges. Biological growth has finally been packaged into a standard .ttf file',
                    )}
                  </p>
                </div>

      <MediaCaption sourceKey="fungal" />
              </div>
            </div>
          </header>
        </article>

        {/* Interactive 3D saddle-stitched Hato Press zine */}
        <div className="editorial-case__book-col">
          <Book3D
            spreads={spreads}
            cover={cover}
            initialCoverMode="front"
            initialSpread={0}
            spreadAspect={1.406}
            preloadIndices={[0, 1, 2]}
            ariaLabel={t(
              'Интерактивная 3D-брошюра Fungal (2022, Hato Press)',
              'Interactive 3D zine Fungal (2022, Hato Press)',
            )}
          />
        </div>

        {/* Interactive variable-axis Fungal type tester */}
        <div className="editorial-case__full">
          <TypeTester
            fontName="Fungal"
            cssFontFamily="Title-FungalVF"
            author={t('Рафаэль Бастид, Жереми Ланд', 'Raphaël Bastide, Jérémy Landes')}
            downloadUrl="/fonts/title/FungalVF.ttf"
            downloadFilename="FungalVF.ttf"
            defaultText="Fungal mycelium"
            defaultSize={92}
            defaultTracking={0}
            axes={axes}
            copyright="Fungal © 2022 Raphaël Bastide, Jérémy Landes"
          />
        </div>
      </section>
    </>
  );
}
