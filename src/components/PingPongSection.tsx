import { MediaCaption } from './MediaCaption';
import { useLanguage } from '../i18n/LanguageContext';
import { ExpandableMedia } from './ExpandableMedia';
import { TypeTester } from './TypeTester';

export function PingPongSection() {
  const { t } = useLanguage();

  return (
    <section
      className="editorial-case-block"
      id="pingpong"
      aria-labelledby="pingpong-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1974</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="pingpong-heading">
              Ping Pong
            </h3>
            <p className="editorial-case__author">
              {t('Эльжбета Кружиньская, фото Зенон Ренке', 'Elżbieta Krużyńska, photos by Zenon Renke')}
            </p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    'В 1974 году в варшавском Центре печатных шрифтов Эльжбета Кружиньская придумала объёмный шрифт из шаров, цилиндров и изогнутых лент',
                    'In 1974, at Warsaw’s Center for Printing Types, Elżbieta Krużyńska designed a three-dimensional typeface made of spheres, cylinders, and curving ribbons',
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'Фотонабор того времени умел печатать только чистый чёрный и белый, без серых полутонов. Чтобы сохранить мягкие блики и 3D-объём, Кружиньская вместе с фотографом Зеноном Ренке переснимала буквы через точечный растр (как в газетной печати), подбирая размер и частоту точек. Технический приём стал главным характером шрифта',
                    'Phototypesetting at the time could reproduce only pure black and white, with no gray halftones. To preserve the soft highlights and 3D volume, Krużyńska and photographer Zenon Renke re-photographed the letters through a halftone dot screen (as in newspaper printing), tuning the size and density of the dots. A technical constraint became the defining character of the typeface',
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      <figure className="editorial-case__spread">
        <ExpandableMedia aspectRatio={1800 / 877}>
          {({ isExpanded, toggle }) => (
            <button
              type="button"
              className={`expandable-media__img-btn${isExpanded ? ' is-expanded' : ''}`}
              onClick={toggle}
              aria-expanded={isExpanded}
              aria-label={
                isExpanded
                  ? t('Свернуть алфавит Ping Pong', 'Collapse Ping Pong alphabet')
                  : t('Увеличить алфавит Ping Pong', 'Expand Ping Pong alphabet')
              }
            >
              <img
                src="/media/ping-pong/poster.webp"
                alt={t(
                  'Алфавит Ping Pong (1974) Эльжбеты Кружиньской и Зенона Ренке',
                  'Ping Pong alphabet (1974) by Elżbieta Krużyńska and Zenon Renke',
                )}
                className="editorial-case__spread-img"
                loading="lazy"
                draggable={false}
              />
            </button>
          )}
        </ExpandableMedia>
      </figure>

      <MediaCaption sourceKey="pingpong" />

      <div className="editorial-case__full">
        <TypeTester
          fontName="Ping Pong"
          cssFontFamily="Title-PingPong"
          author={t('Эльжбета Кружиньская', 'Elżbieta Krużyńska')}
          downloadUrl="/fonts/title/PingPong-Regular.otf"
          downloadFilename="PingPong-Regular.otf"
          defaultText="Ping Pong"
          defaultSize={88}
          defaultTracking={0}
          copyright="Ping-Pong Nowy © 2022 Capitalics"
          placeholder="Ping Pong"
        />
      </div>
    </section>
  );
}
