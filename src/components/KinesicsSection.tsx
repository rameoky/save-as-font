import { MediaCaption } from './MediaCaption';
import { useLanguage } from '../i18n/LanguageContext';
import { ExpandableLoopVideo } from './ExpandableLoopVideo';
import { ExpandableMedia } from './ExpandableMedia';

export function KinesicsSection() {
  const { t } = useLanguage();

  return (
    <section
      className="editorial-case-block"
      id="kinesics"
      aria-labelledby="kinesics-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2026</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="kinesics-heading">
              kinesics.regular
            </h3>
            <p className="editorial-case__author">{t('Женя Бережная', 'Zhenya Berezhnaya')}</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    <>
                      Берлинский проект Жени Бережной (<strong>Omsky</strong>), получивший премию{' '}
                      <strong>Tokyo TDC Prize 2026</strong>, переводит в типографику
                      импровизационный танец и язык телесных жестов — кинесику
                    </>,
                    <>
                      Berlin-based designer Zhenya Berezhnaya’s project (<strong>Omsky</strong>),
                      winner of a <strong>Tokyo TDC Prize 2026</strong>, translates improvisational
                      dance and the language of bodily gesture — kinesics — into typography
                    </>,
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    <>
                      Здесь замыкается самая длинная сквозная линия проекта. Всё началось с
                      рисованных фигур у де Грасси (~1390), Тори (1529), Флётнера (1534) и Брачелли
                      (1632), прошло через авангардную камеру <strong>Abeceda</strong> (1926) и
                      студийную съёмку <strong>Body Type</strong> (1970) — и в 2026 году тело снова
                      становится алфавитом, уже на языке современной диджитал-графики
                    </>,
                    <>
                      Here the project’s longest running thread closes into a circle. It began with
                      drawn figures by de Grassi (~1390), Tory (1529), Flötner (1534), and Bracelli
                      (1632), passed through the avant-garde camera of <strong>Abeceda</strong>{' '}
                      (1926) and the studio photography of <strong>Body Type</strong> (1970) — and
                      in 2026 the body becomes an alphabet once again, now in the language of
                      contemporary digital graphics
                    </>,
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      {/* Expandable variable glyph A specimen sheet */}
      <figure className="editorial-case__spread">
        <ExpandableMedia aspectRatio={2317 / 1234}>
          {({ isExpanded, toggle }) => (
            <button
              type="button"
              className={`expandable-media__img-btn${isExpanded ? ' is-expanded' : ''}`}
              onClick={toggle}
              aria-expanded={isExpanded}
              aria-label={
                isExpanded
                  ? t(
                      'Свернуть таблицу вариаций знака A kinesics.regular',
                      'Collapse glyph A variation chart for kinesics.regular',
                    )
                  : t(
                      'Увеличить таблицу вариаций знака A kinesics.regular',
                      'Expand glyph A variation chart for kinesics.regular',
                    )
              }
            >
              <img
                src="/media/kinesics/letter_a_variable.webp"
                alt={t(
                  'Таблица вариаций буквы A в проекте kinesics.regular Жени Бережной',
                  'Variation chart for the letter A in Zhenya Berezhnaya’s kinesics.regular',
                )}
                className="editorial-case__spread-img"
                style={{ backgroundColor: '#ebebeb' }}
                loading="lazy"
                draggable={false}
              />
            </button>
          )}
        </ExpandableMedia>
      </figure>

      <MediaCaption sourceKey="kinesics" />

      {/* Vimeo videos styled identically to Segmentor (continuous muted loop, expand on click, fixed 32x32 sound button) */}
      <ExpandableLoopVideo
        vimeoId="1002146397"
        aspectRatio={16 / 9}
        label={t(
          'kinesics.regular — движение знака M',
          'kinesics.regular — motion of the letter M',
        )}
      />
      <ExpandableLoopVideo
        vimeoId="1002146701"
        aspectRatio={16 / 9}
        label={t(
          'kinesics.regular — кинетический алфавит',
          'kinesics.regular — kinetic alphabet',
        )}
      />
      <ExpandableLoopVideo
        vimeoId="1008228911"
        aspectRatio={426 / 184}
        label={t(
          'kinesics.regular — композиция malo',
          'kinesics.regular — malo composition',
        )}
      />
    </section>
  );
}
