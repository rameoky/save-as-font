import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { EngravingCards, type EngravingCardItem } from './EngravingCards';
import { SpreadGallery, type SpreadGalleryItem } from './SpreadGallery';

export function SymbiosisSection() {
  const { t } = useLanguage();

  const petriCards = useMemo<EngravingCardItem[]>(
    () => [
      {
        id: 'petri-a',
        src: '/media/symbiosis/petri-1.png',
        title: t('A · Стартовая форма', 'A · Starting Form'),
        alt: t(
          'Чашка Петри с живой колонией бактерий в форме буквы A из проекта Symbiosis (2009)',
          'Petri dish with a living bacterial colony in the shape of the letter A from the Symbiosis project (2009)',
        ),
      },
      {
        id: 'petri-s',
        src: '/media/symbiosis/petri-2.png',
        title: t('S · Рост колонии', 'S · Colony Growth'),
        alt: t(
          'Чашка Петри с растущей жёлтой колонией бактерий в форме буквы S из проекта Symbiosis',
          'Petri dish with a growing yellow bacterial colony in the shape of the letter S from the Symbiosis project',
        ),
      },
      {
        id: 'petri-h',
        src: '/media/symbiosis/petri-3.png',
        title: t('H · Зарастание контура', 'H · Overgrown Contour'),
        alt: t(
          'Чашка Петри, где разросшиеся колонии бактерий и плесени заполнили контур буквы H',
          'Petri dish where overgrown colonies of bacteria and mold have filled the contour of the letter H',
        ),
      },
    ],
    [t],
  );

  const gallery = useMemo<SpreadGalleryItem[]>(
    () => [
      {
        id: 'research-desk',
        src: '/media/symbiosis/research-desk.jpg',
        alt: t(
          'Рабочий стол исследования Symbiosis: деревянные литеры, книга со схемами и чашки Петри с бактериями',
          'Symbiosis research desk featuring wooden type blocks, a diagram book, and Petri dishes with bacteria',
        ),
      },
      {
        id: 'petri-alphabet',
        src: '/media/symbiosis/petri-alphabet.jpg',
        alt: t(
          'Разворот с девятью буквами бактериального алфавита P, S, e, u, F, A, m, o, X в чашках Петри',
          'Spread showing nine letters of the bacterial alphabet P, S, e, u, F, A, m, o, X in Petri dishes',
        ),
        fit: 'contain',
        bgColor: '#eae9e5',
      },
      {
        id: 'colony-macro',
        src: '/media/symbiosis/colony-macro.jpg',
        alt: t(
          'Макросъёмка разросшихся живых колоний бактерий на питательной среде',
          'Macro photograph of overgrown living bacterial colonies on a nutrient medium',
        ),
      },
    ],
    [t],
  );

  return (
    <section
      className="editorial-case-block"
      id="symbiosis"
      aria-labelledby="symbiosis-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2009</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="symbiosis-heading">
              Symbiosis
            </h3>
            <p className="editorial-case__author">{t('Йелте ван Аббема', 'Jelte van Abbema')}</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    'Голландский дизайнер Йелте ван Аббема напечатал буквы живыми колониями бактерий в чашках Петри',
                    'Dutch designer Jelte van Abbema printed letters using living bacterial colonies in Petri dishes',
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'Со временем микроорганизмы размножаются, расползаются по питательной среде, меняют цвет и раздувают контур буквы. Дизайнер задаёт только стартовую форму, а дальше шрифт дорисовывает сам себя',
                    'Over time, the microorganisms multiply, spread across the nutrient medium, shift in color, and swell each letter’s contour. The designer sets only the initial form—from there, the typeface finishes drawing itself',
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      <div className="editorial-case__full">
        <EngravingCards items={petriCards} />
      </div>

      <MediaCaption sourceKey="symbiosis" />

      <figure className="editorial-case__spread">
        <SpreadGallery items={gallery} aspectRatio={450 / 355} />
      </figure>
    </section>
  );
}
