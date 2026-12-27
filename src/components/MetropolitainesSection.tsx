import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { Album3D, type Album3DPage } from './Album3D';
import { TypeTester } from './TypeTester';

export function MetropolitainesSection() {
  const { t } = useLanguage();

  // Front hardcover (0, rigid) + 46 soft interior paper sheets (1..46)
  const guimardAlbumPages: Album3DPage[] = useMemo(
    () =>
      Array.from({ length: 47 }, (_, idx) => {
        const num = String(idx).padStart(2, '0');
        let label = t(`Лист Pl. ${idx - 2}`, `Plate ${idx - 2}`);
        if (idx === 0) label = t('Обложка · Fontes Artistiques', 'Cover · Fontes Artistiques');
        else if (idx === 1) label = t('Форзац', 'Endpaper');
        else if (idx === 2) label = t('Титульный лист', 'Title Page');
        else if (idx === 46) label = 'Table des Matières';

        return {
          id: `guimard-${num}`,
          label,
          src: `/media/metropolitaines/album/${num}.webp?v=2`,
          isRigidCover: idx === 0,
        };
      }),
    [t],
  );

  return (
    <>
      {/* Editorial bridge between Chapter 1 and Chapter 2 */}
      <div className="editorial-bridge">
        <div className="editorial-bridge__content">
          <p className="editorial-copy">
            {t(
              <>
                За четыре с половиной века ручная графика успела превратить в буквы почти всё, что
                попадалось на глаза: зверей, анатомию, циркули, дворцы, руины и срубленные деревья.
                В 1845 году этот метод добрался до массовой печати — и упёрся в потолок
                буквальности. В XX веке меняется сама площадка для эксперимента. В{' '}
                <strong>Главе 2</strong> на первый план выходят модуль, материал и среда
              </>,
              <>
                Over four and a half centuries, hand-drawn graphic art turned nearly everything in
                sight into letters: beasts, anatomy, compasses, palaces, ruins, and felled trees. By
                1845, that method had reached mass print—and hit the ceiling of literalism. In the
                twentieth century, the arena for experimentation shifts. In{' '}
                <strong>Chapter 2</strong>, module, material, and environment take center stage
              </>,
            )}
          </p>
        </div>
      </div>

      {/* Глава 2 + первый кейс: Metropolitaines */}
      <section className="editorial-chapter" id="chapter-2" aria-labelledby="chapter-2-heading">
        <div className="editorial-chapter__intro">
          <p className="editorial-year-range" aria-label="1900 — 1974">
            <span>1900</span>
            <span>1974</span>
          </p>

          <div>
            <p className="editorial-eyebrow">{t('глава 2', 'chapter 2')}</p>
            <h2 className="editorial-heading" id="chapter-2-heading">
              {t('Началась механика', 'Mechanics began')}
            </h2>
          </div>
        </div>

        <article
          className="editorial-case__header-wrap"
          id="metropolitaines"
          aria-labelledby="metropolitaines-heading"
        >
          <header className="editorial-case__header">
            <p className="editorial-case__year">1900</p>
            <div className="editorial-case__meta">
              <h3 className="editorial-case__title" id="metropolitaines-heading">
                Metropolitaines
              </h3>
              <p className="editorial-case__author">{t('Эктор Гимар', 'Hector Guimard')}</p>
              <div className="editorial-case__body">
                <p className="editorial-copy">
                  {t(
                    <>
                      В 1900 году архитектор Эктор Гимар проектирует входы в новое парижское метро.
                      Над лестницами появляются чугунные арки с надписью{' '}
                      <strong>MÉTROPOLITAIN</strong>
                    </>,
                    <>
                      In 1900, architect Hector Guimard designed the entrances for the new Paris
                      Métro. Cast-iron arches rose above the staircases bearing the word{' '}
                      <strong>MÉTROPOLITAIN</strong>
                    </>,
                  )}
                </p>
              </div>
            </div>
          </header>
        </article>

        {/* Enameled cast-iron METROPOLITAIN sign cutout */}
        <figure className="editorial-case__book-col editorial-metro-sign">
          <img
            src="/media/metropolitaines/sign.webp"
            alt={t(
              'Эмалированная чугунная вывеска MÉTROPOLITAIN парижского метро работы Эктора Гимара (1900)',
              'Enameled cast-iron MÉTROPOLITAIN Paris Métro sign by Hector Guimard (1900)',
            )}
            className="editorial-metro-sign__img"
            loading="lazy"
            draggable={false}
          />
        </figure>

        <MediaCaption sourceKey="metropolitaines-sign" />

        {/* Follow-up editorial copy */}
        <div className="editorial-case__followup">
          <p className="editorial-copy">
            {t(
              'Буквы здесь отлиты из того же металла и по тем же кривым, что перила, фонари и козырьки павильонов: стебли растений, бутоны, прожилки листьев и крылья стрекозы. Вывеска работает как часть самого здания и задаёт единый визуальный код всему городу',
              'Here the letters are cast from the same metal and drawn along the same curves as the railings, lamps, and glass canopies: plant stems, buds, leaf veins, and dragonfly wings. The sign functions as part of the architecture itself, setting a unified visual code for the entire city',
            )}
          </p>
        </div>

        {/* Interactive 3D single-sheet architectural album (Fontes Artistiques, Style Guimard, 1907) */}
        <div className="editorial-case__book-col">
          <Album3D
            pages={guimardAlbumPages}
            backCoverSrc="/media/metropolitaines/album/47.webp?v=2"
            backCoverLabel={t('Задняя обложка', 'Back cover')}
            initialPage={4}
            pageAspect={1240 / 900}
            ariaLabel={t(
              'Интерактивный 3D-альбом Fontes Artistiques (Style Guimard, 1907) Эктора Гимара',
              'Interactive 3D album Fontes Artistiques (Style Guimard, 1907) by Hector Guimard',
            )}
          />
        </div>

        <MediaCaption sourceKey="metropolitaines-album" />

        {/* Interactive Metropolitaines type tester */}
        <div className="editorial-case__full">
          <TypeTester
            fontName="Metropolitaines"
            cssFontFamily="Title-Metropolitaines"
            author={t('Эктор Гимар', 'Hector Guimard')}
            downloadUrl="/fonts/title/Metropolitaines-Regular.otf"
            downloadFilename="Metropolitaines-Regular.otf"
            defaultText="METROPOLITAINES"
            defaultSize={72}
            defaultTracking={0}
            copyright="Metropolitaines © 1993 PhotoLettering"
            placeholder="TYPE IN LATIN A–Z"
          />
        </div>
      </section>
    </>
  );
}
