import { useLanguage } from '../i18n/LanguageContext';
import { HistoryBuilder } from './HistoryBuilder';

export function HistorySection() {
  const { t } = useLanguage();

  return (
    <>
      {/* Editorial bridge between Chapter 2 and Chapter 3 */}
      <div className="editorial-bridge">
        <div className="editorial-bridge__content">
          <p className="editorial-copy">
            {t(
              <>
                В XX веке эксперименты с формой дошли до модулей и машин, но сам шрифт всё ещё
                оставался застывшим. В новом веке меняется сама его природа — буквы начинают
                собираться, двигаться и реагировать в реальном времени. В <strong>Главе 3</strong>{' '}
                шрифты становятся динамическими
              </>,
              <>
                In the 20th century, experiments with form evolved into modular systems and machines,
                yet type itself remained static. In the new century, its very nature shifts—letters
                begin to assemble, move, and respond in real time. In <strong>Chapter 3</strong>,
                typefaces become dynamic
              </>,
            )}
          </p>
        </div>
      </div>

      {/* Chapter 3 + first case study: History */}
      <section className="editorial-chapter" id="chapter-3" aria-labelledby="chapter-3-heading">
        <div className="editorial-chapter__intro">
          <p className="editorial-year-range" aria-label="2008 — 2020">
            <span>2008</span>
            <span>2020</span>
          </p>

          <div>
            <p className="editorial-eyebrow">{t('глава 3', 'chapter 3')}</p>
            <h2 className="editorial-heading" id="chapter-3-heading">
              {t('Время и звук', 'Time and Sound')}
            </h2>
          </div>
        </div>

        <article
          className="editorial-case__header-wrap"
          id="history"
          aria-labelledby="history-heading"
        >
          <header className="editorial-case__header">
            <p className="editorial-case__year">2008</p>
            <div className="editorial-case__meta">
              <h3 className="editorial-case__title" id="history-heading">
                History
              </h3>
              <p className="editorial-case__author">{t('Питер Билак', 'Peter Biľak')}</p>
              <div className="editorial-case__body">
                <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                  <p className="editorial-copy">
                    {t(
                      'В 2008 году Питер Билак собрал History — систему из 21 отдельного шрифта-слоя на одном общем скелете римских прописных',
                      'In 2008, Peter Biľak created History—a system of 21 separate font layers built on a single shared skeleton of Roman capitals',
                    )}
                  </p>
                  <p className="editorial-copy">
                    {t(
                      'Каждый слой отвечает за свою эпоху или приём. Их накладывают друг на друга прямо поверх одного текста, получая тысячи комбинаций. Типографика работает как конструктор слоёв в графическом редакторе',
                      'Each layer represents a distinct era or typographic technique. Stacked directly on top of the same text, they generate thousands of combinations. Typography operates like a layer builder inside a graphics editor',
                    )}
                  </p>
                </div>
              </div>
            </div>
          </header>
        </article>

        {/* Interactive History multi-layer lettering builder */}
        <div className="editorial-case__full">
          <HistoryBuilder />
        </div>
      </section>
    </>
  );
}
