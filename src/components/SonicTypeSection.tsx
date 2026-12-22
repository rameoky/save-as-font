import { useLanguage } from '../i18n/LanguageContext';
import { SonicTypeTester } from './SonicTypeTester';

export function SonicTypeSection() {
  const { t } = useLanguage();

  return (
    <section
      className="editorial-case-block"
      id="sonictype"
      aria-labelledby="sonictype-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2022</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="sonictype-heading">
              SONICTYPE
            </h3>
            <p className="editorial-case__author">{t('Джейк Ричардсон', 'Jake Richardson')}</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    <>
                      Лондонский дизайнер Джейк Ричардсон написал <strong>SONICTYPE</strong> на
                      P5.js — браузерный генератор, где контур буквы расщепляется на серию
                      расходящихся акустических волн
                    </>,
                    <>
                      London designer Jake Richardson wrote <strong>SONICTYPE</strong> in P5.js — a
                      browser-based generator where each letter contour splits into a series of
                      radiating acoustic waves
                    </>,
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'Пользователю доступны четыре параметра — масштаб, ширина ленты, плотность линий и толщина штриха — плюс переключение между движением курсора и реакцией на звук. Текст ведёт себя как осциллограф, рисующий буквы в реальном времени',
                    'Users get four parameters — scale, ribbon width, line density, and stroke weight — plus a switch between cursor movement and audio reactivity. Text behaves like an oscilloscope drawing letters in real time',
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      <div className="editorial-case__full">
        <SonicTypeTester />
      </div>
    </section>
  );
}
