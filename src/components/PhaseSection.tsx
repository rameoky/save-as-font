import { useLanguage } from '../i18n/LanguageContext';
import { PhaseTester } from './PhaseTester';

export function PhaseSection() {
  const { t } = useLanguage();

  return (
    <section
      className="editorial-case-block"
      id="phase"
      aria-labelledby="phase-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2017</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="phase-heading">
              Phase
            </h3>
            <p className="editorial-case__author">{t('Элиас Ханцер', 'Elias Hanzer')}</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    'Берлинский дизайнер Элиас Ханцер (веб-инструмент — Флориан Зиа) собрал Phase — модульный вариативный шрифт, который меняется в браузере в реальном времени',
                    'Berlin designer Elias Hanzer (with web tool by Florian Zia) built Phase—a modular variable typeface that transforms in the browser in real time',
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'Каждая буква состоит из геометрических блоков, управляемых тремя осями (PH1, PH2, PH3). Двигать их можно ползунками, случайным генератором или прямо голосом через микрофон',
                    'Each letter is composed of geometric blocks driven by three axes (PH1, PH2, PH3). They can be controlled with sliders, a randomizer, or live voice input through a microphone',
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      {/* Interactive audio-reactive Phase variable font tester (no font download) */}
      <div className="editorial-case__full">
        <PhaseTester />
      </div>
    </section>
  );
}
