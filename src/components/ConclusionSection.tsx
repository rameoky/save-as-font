import { useLanguage } from '../i18n/LanguageContext';

export function ConclusionSection() {
  const { t } = useLanguage();

  return (
    <section
      className="editorial-chapter"
      id="conclusion"
      aria-labelledby="conclusion-heading"
    >
      <div className="editorial-chapter__intro">
        <p className="editorial-year-range" aria-label="1390 — 2026">
          <span>1390</span>
          <span>2026</span>
        </p>

        <div>
          <p className="editorial-eyebrow">{t('финал', 'finale')}</p>
          <h2 className="editorial-heading" id="conclusion-heading">
            {t('Заключение', 'Conclusion')}
          </h2>
        </div>
      </div>

      <div className="editorial-case__header-wrap">
        <div className="editorial-case__header">
          <div aria-hidden="true" />
          <div className="editorial-case__meta">
            <div className="editorial-case__body" style={{ marginTop: 0 }}>
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    'За годы развития типографики изменилось почти всё: пергамент, ксилография, литография, свинцовый набор, фотонабор, PostScript и вариативные оси',
                    'Over centuries of typography, almost everything has changed: parchment, woodcut, lithography, metal type, phototypesetting, PostScript, and variable axes',
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'При этом новые технологии добавляли свежие инструменты, а старые приёмы оставались актуальны. В 2026 году дизайнеры снова переводят в алфавит тело и городские детали, как в XVI веке, — только теперь на языке цифровых модулей',
                    'Yet each new technology added fresh tools while older approaches remained just as relevant. In 2026, designers are once again turning the human body and urban details into alphabets, just as they did in the 16th century — only now in the language of digital modules',
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'Мы начинали с вопроса: где заканчивается предмет, явление, и начинается буква? Ответ простой: буква начинается с формы в обычных вещах вокруг',
                    'We started with a question: where does an object or phenomenon end, and where does a letter begin? The answer is simple: a letter begins with a form found in the ordinary things around us',
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'Все способы создания букв работают до сих пор. Достаточно посмотреть по сторонам и сохранить что-нибудь как шрифт',
                    'Every method of making letters still works today. All it takes is looking around and saving something as a font',
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
