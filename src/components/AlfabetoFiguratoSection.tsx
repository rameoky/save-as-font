import { MediaCaption } from './MediaCaption';
import { ExpandableMedia } from './ExpandableMedia';
import { useLanguage } from '../i18n/LanguageContext';

export function AlfabetoFiguratoSection() {
  const { t } = useLanguage();
  return (
    <section
      className="editorial-case-block"
      id="alfabeto-figurato"
      aria-labelledby="alfabeto-figurato-heading"
    >
      {/* Header aligned to right case column */}
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1632</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="alfabeto-figurato-heading">
              Alfabeto figurato
            </h3>
            <p className="editorial-case__author">
              {t('Джованни Баттиста Брачелли', 'Giovanni Battista Bracelli')}
            </p>
            <div className="editorial-case__body">
              <p className="editorial-copy">
                {t(
                  <>
                    Вся азбука Брачелли уместилась на одном офортном листе, отпечатанном в Неаполе в
                    1632 году. Сплошной барочный театр и акробатика. <strong>Y</strong> стоит на
                    руках, раскинув ноги рогаткой; <strong>Z</strong> держит натянутый лук по линии
                    верхнего штриха; <strong>O</strong> складывается из трёх тел, сцепленных в живое
                    кольцо; а перекладина <strong>H</strong> — это человек, зависший горизонтально в
                    воздухе между двумя стоящими партнёрами
                  </>,
                  <>
                    Bracelli’s entire alphabet fits onto a single etching plate printed in Naples in
                    1632. It is pure baroque theater and acrobatics. <strong>Y</strong> balances on
                    its hands with legs splayed like a slingshot; <strong>Z</strong> pulls a taut
                    bow along its top bar; <strong>O</strong> is formed by three bodies linked into
                    a living ring; and the crossbar of <strong>H</strong> is a man suspended
                    horizontally in midair between two standing partners
                  </>,
                )}
              </p>
            </div>
          </div>
        </header>
      </div>

      {/* Etching plate with smooth in-flow full-width expansion */}
      <figure className="editorial-case__spread">
        <ExpandableMedia aspectRatio={1274 / 1147}>
          {({ isExpanded, toggle }) => (
            <button
              type="button"
              className={`expandable-media__img-btn${isExpanded ? ' is-expanded' : ''}`}
              onClick={toggle}
              aria-expanded={isExpanded}
              aria-label={t(
                isExpanded
                  ? 'Свернуть офорт Alfabeto figurato'
                  : 'Увеличить офорт Alfabeto figurato',
                isExpanded
                  ? 'Collapse Alfabeto figurato etching'
                  : 'Expand Alfabeto figurato etching',
              )}
            >
              <img
                src="/media/alfabeto-figurato/bracelli.webp"
                alt={t(
                  'Офортный лист Джованни Баттисты Брачелли Alfabeto figurato (1632) с акробатическим алфавитом из человеческих фигур',
                  'Giovanni Battista Bracelli’s etching plate Alfabeto figurato (1632) featuring an acrobatic alphabet of human figures',
                )}
                className="editorial-case__spread-img"
                loading="lazy"
                draggable={false}
              />
            </button>
          )}
        </ExpandableMedia>
      </figure>

      <MediaCaption sourceKey="alfabeto-figurato" />
    </section>
  );
}
