import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { ExpandableMedia } from './ExpandableMedia';
import { TypeTester } from './TypeTester';
import { VinylSleeve3D, type VinylViewOption } from './VinylSleeve3D';
import { useLanguage } from '../i18n/LanguageContext';

export function RusticSection() {
  const { lang, t } = useLanguage();

  const burningSpearViews = useMemo<VinylViewOption[]>(
    () => [
      { mode: 'front', label: t('Фронт', 'Front') },
      { mode: 'outer', label: t('Внешний разворот', 'Outer spread') },
      { mode: 'back', label: t('Бэк', 'Back') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang],
  );

  const trafficViews = useMemo<VinylViewOption[]>(
    () => [
      { mode: 'front', label: t('Фронт', 'Front') },
      { mode: 'inner', label: t('Внутренний разворот', 'Inner spread') },
      { mode: 'back', label: t('Бэк', 'Back') },
      { mode: 'outer', label: t('Внешний разворот', 'Outer spread') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang],
  );

  return (
    <section
      className="editorial-case-block"
      id="rustic"
      aria-labelledby="rustic-heading"
    >
      {/* Header aligned to right case column */}
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1845</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="rustic-heading">
              Rustic
            </h3>
            <p className="editorial-case__author">Vincent Figgins Foundry</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    <>
                      Всё, что мы видели в этой главе до 1845 года — от бестиария де Грасси до
                      соборов Базоли, — объединяло одно жёсткое ограничение:{' '}
                      <strong>этим нельзя было набрать текст</strong>. Каждую страницу рисовали,
                      резали на доске или печатали с камня как отдельную картинку
                    </>,
                    <>
                      Everything we have seen in this chapter before 1845 — from de&apos; Grassi’s
                      bestiary to Basoli’s cathedrals — shared one hard limit:{' '}
                      <strong>you couldn’t set text with it</strong>. Every page had to be drawn,
                      cut on a woodblock, or printed from stone as a standalone image
                    </>,
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    <>
                      В 1845 году лондонская словолитня <strong>Vincent Figgins</strong> сломала
                      этот барьер и отлила в металле <strong>Rustic</strong> (в истории его часто
                      зовут <strong>Log Cabin</strong>). Каждая литера здесь буквально сколочена из
                      брёвен, сучков и обрубленных веток, но теперь это{' '}
                      <strong>серийный наборный шрифт</strong>. Любой типограф мог купить кассу,
                      набрать заголовок афиши за пять минут и пустить её тысячным тиражом на уличные
                      тумбы
                    </>,
                    <>
                      In 1845, the London foundry <strong>Vincent Figgins</strong> broke that
                      barrier and cast <strong>Rustic</strong> in metal (often remembered as{' '}
                      <strong>Log Cabin</strong>). Every sort is literally nailed together out of
                      logs, knots, and lopped branches, yet now it is a{' '}
                      <strong>commercial movable typeface</strong>. Any printer could buy a case,
                      set a poster headline in five minutes, and run a thousand copies straight onto
                      street kiosks
                    </>,
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      {/* Album 1: Burning Spear — Man in the Hills (1976), 3D unfolding vinyl jacket */}
      <div className="editorial-case__full">
        <VinylSleeve3D
          frontSrc="/media/rustic/bs_front.webp?v=2"
          backSrc="/media/rustic/bs_back.webp?v=2"
          spineSrc="/media/rustic/bs_spine.webp?v=2"
          cornerCut={0.069}
          views={burningSpearViews}
          initialView="outer"
          ariaLabel={t(
            'Интерактивная 3D-обложка винилового альбома Burning Spear — Man in the Hills (1976)',
            'Interactive 3D vinyl sleeve for Burning Spear — Man in the Hills (1976)',
          )}
        />
      </div>

      {/* Album 2: Traffic — John Barleycorn Must Die (1970), 3D gatefold vinyl jacket */}
      <div className="editorial-case__full">
        <VinylSleeve3D
          frontSrc="/media/rustic/tr_front.webp"
          backSrc="/media/rustic/tr_back.webp"
          spineSrc="/media/rustic/tr_spine.webp"
          innerLeftSrc="/media/rustic/tr_inner_left.webp"
          innerRightSrc="/media/rustic/tr_inner_right.webp"
          views={trafficViews}
          initialView="outer"
          ariaLabel={t(
            'Интерактивная 3D-обложка винилового альбома Traffic — John Barleycorn Must Die (1970)',
            'Interactive 3D vinyl sleeve for Traffic — John Barleycorn Must Die (1970)',
          )}
        />
      </div>

      {/* Flat rectified Bear Mountain Inn brochure */}
      <figure className="editorial-case__spread">
        <ExpandableMedia aspectRatio={1540 / 1080}>
          {({ isExpanded, toggle }) => (
            <button
              type="button"
              className={`expandable-media__img-btn${isExpanded ? ' is-expanded' : ''}`}
              onClick={toggle}
              aria-expanded={isExpanded}
              aria-label={t(
                isExpanded
                  ? 'Свернуть брошюру Bear Mountain Inn'
                  : 'Увеличить брошюру Bear Mountain Inn',
                isExpanded
                  ? 'Collapse Bear Mountain Inn brochure'
                  : 'Expand Bear Mountain Inn brochure',
              )}
            >
              <img
                src="/media/rustic/bear_brochure.webp?v=2"
                alt={t(
                  'Выровненная брошюра Bear Mountain Inn State Park с набором в стиле Rustic',
                  'Rectified Bear Mountain Inn State Park brochure set in a Rustic-style typeface',
                )}
                className="editorial-case__spread-img"
                loading="lazy"
                draggable={false}
              />
            </button>
          )}
        </ExpandableMedia>
      </figure>

      <MediaCaption sourceKey="rustic-brochure" />

      {/* Interactive Rustic / Pinewood type tester with copyright */}
      <div className="editorial-case__full">
        <TypeTester
          fontName="Rustic"
          cssFontFamily="Title-Pinewood"
          author="Vincent Figgins Foundry"
          downloadUrl="/fonts/title/Pinewood.ttf"
          downloadFilename="Pinewood.ttf"
          defaultText="RUSTIC"
          defaultSize={78}
          defaultTracking={0}
          copyright="Pinewood © 1993 Richard William Mueller"
          placeholder="TYPE IN LATIN A–Z"
        />
      </div>
    </section>
  );
}
