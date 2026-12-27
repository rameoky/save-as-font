import { MediaCaption } from './MediaCaption';
import { useLanguage } from '../i18n/LanguageContext';
import { ExpandableMedia } from './ExpandableMedia';

export function BodyTypeSection() {
  const { t } = useLanguage();

  return (
    <section
      className="editorial-case-block"
      id="body-type"
      aria-labelledby="body-type-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1970</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="body-type-heading">
              Body Type
            </h3>
            <p className="editorial-case__author">
              {t('Антон Беке, фото Геерт Койман', 'Anthon Beeke, photos by Geert Kooiman')}
            </p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    <>
                      В 1970 году нидерландский графический дизайнер Антон Беке и фотограф Геерт
                      Койман выпускают портфолио из 30 карточек <strong>Kwadraat-Blad</strong>.
                      Внутри — полный латинский алфавит и знаки препинания, собранные из обнажённых
                      человеческих тел
                    </>,
                    <>
                      In 1970, Dutch graphic designer Anthon Beeke and photographer Geert Kooiman
                      published the 30-card portfolio <strong>Kwadraat-Blad</strong>. Inside was a
                      full Latin alphabet and punctuation set constructed from nude human bodies
                    </>,
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'Камера висит вертикально под потолком студии, а группы моделей выкладывают на белом полу силуэты антиквенных прописных букв с засечками и контрастом штрихов. В разгар эпохи компьютерных шрифтов телесный алфавит возвращается в самой буквальной форме',
                    'A camera hung vertically from the studio ceiling while groups of models arranged themselves on a white floor to form the silhouettes of serif capitals with stroke contrast. At the height of the computer-font era, the human-body alphabet returned in its most literal form',
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      <figure className="editorial-case__spread">
        <ExpandableMedia aspectRatio={1600 / 1131}>
          {({ isExpanded, toggle }) => (
            <button
              type="button"
              className={`expandable-media__img-btn${isExpanded ? ' is-expanded' : ''}`}
              onClick={toggle}
              aria-expanded={isExpanded}
              aria-label={
                isExpanded
                  ? t('Свернуть лист алфавита Body Type', 'Collapse Body Type alphabet sheet')
                  : t('Увеличить лист алфавита Body Type', 'Expand Body Type alphabet sheet')
              }
            >
              <img
                src="/media/body-type/alphabet.webp"
                alt={t(
                  'Алфавит Body Type (1970) Антона Беке и Геерта Коймана из портфолио Kwadraat-Blad',
                  'Body Type alphabet (1970) by Anthon Beeke and Geert Kooiman from the Kwadraat-Blad portfolio',
                )}
                className="editorial-case__spread-img"
                loading="lazy"
                draggable={false}
              />
            </button>
          )}
        </ExpandableMedia>
      </figure>

      <MediaCaption sourceKey="body-type" />
    </section>
  );
}
