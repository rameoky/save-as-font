import { TypeTester } from './TypeTester';
import { useLanguage } from '../i18n/LanguageContext';

export function LettresFantastiquesSection() {
  const { t } = useLanguage();
  return (
    <section
      className="editorial-case-block"
      id="lettres-fantastiques"
      aria-labelledby="lettres-fantastiques-heading"
    >
      {/* Header aligned to right case column */}
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1529</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="lettres-fantastiques-heading">
              Lettres Fantastiques
            </h3>
            <p className="editorial-case__author">{t('Жоффруа Тори', 'Geoffroy Tory')}</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    <>
                      В самом конце книги про строгую геометрию и пропорции тела Тори добавляет
                      неожиданный бонус — <strong>Lettres Fantastiques</strong>. Все буквы здесь
                      собраны из инструментов и предметов из мастерской
                    </>,
                    <>
                      At the very end of a book devoted to strict geometry and bodily proportion,
                      Tory slips in an unexpected bonus — <strong>Lettres Fantastiques</strong>.
                      Every letter here is built from workshop tools and everyday objects
                    </>,
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    <>
                      <strong>A</strong> — циркуль, <strong>E</strong> — лук со стрелой,{' '}
                      <strong>F</strong> — коса, <strong>L</strong> — топор, <strong>N</strong> —
                      подкова, <strong>X</strong> — ножницы, <strong>Z</strong> — мастерок каменщика
                    </>,
                    <>
                      <strong>A</strong> is a pair of compasses, <strong>E</strong> a bow and arrow,{' '}
                      <strong>F</strong> a scythe, <strong>L</strong> an axe, <strong>N</strong> a
                      horseshoe, <strong>X</strong> shears, <strong>Z</strong> a mason’s trowel
                    </>,
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      {/* Interactive Lettres Fantastiques type tester (same component & style) */}
      <div className="editorial-case__full">
        <TypeTester
          fontName="Lettres Fantastiques"
          cssFontFamily="Title-LettresFantastiques"
          author={t('Жоффруа Тори', 'Geoffroy Tory')}
          downloadUrl="/fonts/title/LettresFantastiques-Regular.otf"
          downloadFilename="LettresFantastiques-Regular.otf"
          defaultText="Lettres Fantastiques"
          defaultSize={84}
          copyright={t(
            'Lettres Fantastiques, по гравюрам Жоффруа Тори, 1529',
            'Lettres Fantastiques, after engravings by Geoffroy Tory, 1529',
          )}
          defaultTracking={-0.02}
          placeholder="TYPE IN LATIN A–Z"
        />
      </div>
    </section>
  );
}
