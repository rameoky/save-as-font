import { useLanguage } from '../i18n/LanguageContext';
import { MediaCaption } from './MediaCaption';
import { Paperback3D } from './Paperback3D';
import { VinylDisc3D } from './VinylDisc3D';
import { TypeTester } from './TypeTester';

export function GeminiComputerSection() {
  const { t } = useLanguage();

  return (
    <section
      className="editorial-case-block"
      id="bd-geminis"
      aria-labelledby="gemini-computer-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1966</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="gemini-computer-heading">
              Gemini Computer
            </h3>
            <p className="editorial-case__author">{t('Франко Гриньяни', 'Franco Grignani')}</p>
            <div className="editorial-case__body">
              <p className="editorial-copy">
                {t(
                  'Через несколько лет после банковских стандартов техническая форма уходит в поп-культуру. Миланский дизайнер Франко Гриньяни берёт характерные жирные наплывы американского магнитного стандарта E-13B и разворачивает их в полный алфавит — Gemini Computer',
                  'Just a few years after the banking standards, technical forms crossed into pop culture. Milanese designer Franco Grignani took the signature bold terminals of the American magnetic standard E-13B and expanded them into a complete alphabet—Gemini Computer',
                )}
              </p>
            </div>
          </div>
        </header>
      </div>

      {/* 1. 3D rotating paperback — Keith Murgatroyd, Modern Graphics (1969) */}
      <div className="editorial-case__book-col">
        <Paperback3D
          frontSrc="/media/gemini-computer/mg_front.webp"
          backSrc="/media/gemini-computer/mg_back.webp"
          aspect={0.7}
          spineColor={[0.12, 0.12, 0.12]}
          paperColor={[0.87, 0.84, 0.77]}
          ariaLabel={t(
            'Интерактивная 3D-книга Modern Graphics (Keith Murgatroyd)',
            'Interactive 3D book Modern Graphics (Keith Murgatroyd)',
          )}
        />
        <MediaCaption sourceKey="gemini-modern-graphics" align="inline" />
      </div>

      {/* 2. 3D vinyl record — Mort Garson, Music from Patch Cord Productions */}
      <div className="editorial-case__book-col">
        <VinylDisc3D
          frontSrc="/media/gemini-computer/vinyl_front.webp"
          backSrc="/media/gemini-computer/vinyl_back.webp"
          discSrc="/media/gemini-computer/vinyl_disc.webp"
          sleeveColor={[0.64, 0.59, 0.2]}
          ariaLabel={t(
            'Интерактивная 3D-пластинка Mort Garson — Music from Patch Cord Productions',
            'Interactive 3D vinyl record Mort Garson — Music from Patch Cord Productions',
          )}
        />
        <MediaCaption sourceKey="gemini-vinyl" align="inline" />
      </div>

      {/* 3. Static book cover — Pubblicità in Italia 1964–1965 (no 3D, no zoom) */}
      <div className="editorial-case__book-col">
        <figure className="editorial-static-book">
          <img
            src="/media/gemini-computer/pubblicita.webp"
            alt={t(
              'Обложка ежегодника Pubblicità in Italia 1964–1965',
              'Cover of the yearbook Pubblicità in Italia 1964–1965',
            )}
            className="editorial-static-book__img"
            loading="lazy"
          />
        </figure>
        <MediaCaption sourceKey="gemini-pubblicita" align="inline" />
      </div>

      {/* TypeTester — BD Geminis */}
      <div className="editorial-case__full">
        <TypeTester
          fontName="BD Geminis"
          cssFontFamily="Title-BDGeminis"
          author={t('Франко Гриньяни', 'Franco Grignani')}
          downloadUrl="/fonts/title/BD-Geminis.otf"
          downloadFilename="BD-Geminis.otf"
          defaultText="GEMINI COMPUTER"
          defaultSize={78}
          defaultTracking={0}
          copyright="BD Geminis © 2003 H1reber, Lopetz"
          placeholder="TYPE IN LATIN A–Z"
        />
      </div>
    </section>
  );
}
