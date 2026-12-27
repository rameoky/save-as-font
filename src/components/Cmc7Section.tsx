import { useLanguage } from '../i18n/LanguageContext';
import { TypeTester } from './TypeTester';

export function Cmc7Section() {
  const { t } = useLanguage();

  return (
    <section className="editorial-case-block" id="cmc7" aria-labelledby="cmc7-heading">
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1961</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="cmc7-heading">
              CMC-7
            </h3>
            <p className="editorial-case__author">Compagnie des Machines Bull</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    'В 1961 году французская компания Compagnie des Machines Bull выпускает CMC-7 — европейский стандарт для автоматического чтения банковских чеков',
                    'In 1961, the French company Compagnie des Machines Bull released CMC-7, the European standard for automated bank check reading',
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'Каждый знак здесь разрезан на семь вертикальных полос, напечатанных магнитными чернилами. Расстояния между полосами — узкие и широкие — работают как штрих-код: магнитная головка считывает импульсы и без ошибок определяет цифру или букву. Впервые в истории внешний вид шрифта целиком продиктован машинным зрением',
                    'Every character is sliced into seven vertical bars printed in magnetic ink. The gaps between them—narrow and wide—act like a barcode: a magnetic head reads the pulses and identifies each digit or letter without error. For the first time in history, the form of a typeface was dictated entirely by machine vision',
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      <div className="editorial-case__full">
        <TypeTester
          fontName="CMC-7"
          cssFontFamily="Title-CMC7"
          author="Compagnie des Machines Bull"
          downloadUrl="/fonts/title/Cmc7.ttf"
          downloadFilename="Cmc7.ttf"
          defaultText="CMC-7"
          defaultSize={84}
          defaultTracking={0}
          copyright="CMC-7 · Harold Lohner, 1998 (Public Domain)"
          placeholder="TYPE IN LATIN A–Z / 0–9"
        />
      </div>
    </section>
  );
}
