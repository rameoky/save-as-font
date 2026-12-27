import { MediaCaption } from './MediaCaption';
import { HeightMapTilt } from './HeightMapTilt';
import { ExpandableMedia } from './ExpandableMedia';
import { ChampFleurySection } from './ChampFleurySection';
import { LettresFantastiquesSection } from './LettresFantastiquesSection';
import { MenschenalphabetSection } from './MenschenalphabetSection';
import { NovaAlphatiSection } from './NovaAlphatiSection';
import { AlfabetoFiguratoSection } from './AlfabetoFiguratoSection';
import { ArchitectonischesSection } from './ArchitectonischesSection';
import { AlphabetDiaboliqueSection } from './AlphabetDiaboliqueSection';
import { GothiqueComposeeSection } from './GothiqueComposeeSection';
import { AlfabetoPittoricoSection } from './AlfabetoPittoricoSection';
import { RusticSection } from './RusticSection';
import { MetropolitainesSection } from './MetropolitainesSection';
import { AbecedaSection } from './AbecedaSection';
import { SuperVelozSection } from './SuperVelozSection';
import { Cmc7Section } from './Cmc7Section';
import { GeminiComputerSection } from './GeminiComputerSection';
import { BodyTypeSection } from './BodyTypeSection';
import { PingPongSection } from './PingPongSection';
import { HistorySection } from './HistorySection';
import { SymbiosisSection } from './SymbiosisSection';
import { OcclusionSection } from './OcclusionSection';
import { GoertekSection } from './GoertekSection';
import { PhaseSection } from './PhaseSection';
import { HyphaSection } from './HyphaSection';
import { FungalSection } from './FungalSection';
import { ExposureSection } from './ExposureSection';
import { SonicTypeSection } from './SonicTypeSection';
import { PhonoSection } from './PhonoSection';
import { RajolaSection } from './RajolaSection';
import { LesOuvrieresSection } from './LesOuvrieresSection';
import { PhylumSection } from './PhylumSection';
import { SegmentorSection } from './SegmentorSection';
import { KinesicsSection } from './KinesicsSection';
import { VeneziaSection } from './VeneziaSection';
import { BerlinSection } from './BerlinSection';
import { ConclusionSection } from './ConclusionSection';
import { CreditsSection } from './CreditsSection';
import { useLanguage } from '../i18n/LanguageContext';
import './LongreadEditorial.css';

export function TaccuinoSection() {
  const { t } = useLanguage();
  return (
    <div className="editorial">
      {/* Пролог / Prologue (Figma Frame 3: 54:183–54:200) */}
      <section className="editorial-prologue" id="prologue" aria-labelledby="prologue-heading">
        <p className="editorial-year-range" aria-label="1390 — 2026">
          <span>1390</span>
          <span>2026</span>
        </p>

        <div className="editorial-prologue__content">
          <p className="editorial-eyebrow">{t('пролог', 'prologue')}</p>
          <h2 className="editorial-heading" id="prologue-heading">
            {t(
              'Как тела, города, машины, материя и звук превращаются в буквы',
              'How bodies, cities, machines, matter, and sound turn into letters',
            )}
          </h2>

          <div className="editorial-copy-stack">
            <p className="editorial-copy">
              {t(
                'Больше 600 лет художники, архитекторы и дизайнеры собирают буквы из мира вокруг: из человеческих тел, планов дворцов, срубленных веток, уличных фонарей, плесени, муравьёв, и ударов по драм-пэду',
                'For over 600 years, artists, architects, and designers have built letters out of the world around them: human bodies, palace floor plans, cut branches, streetlamps, mold, ants, and drum-pad hits',
              )}
            </p>
            <p className="editorial-copy">
              {t(
                'За шесть веков история сделала виток. Всё началось с ручных букв из тел и зданий, прошло через машины, код, биологию и звук — и в 2026-м вернулось к телу и городским объектам, уже в цифровом формате',
                'Over six centuries, the story has come full circle. It began with handmade letters drawn from bodies and buildings, passed through machines, code, biology, and sound — and in 2026 returned to the body and urban objects, now in digital form',
              )}
            </p>
            <p className="editorial-copy">
              {t(
                'Этот лонгрид интерактивный и лучше выглядит в десктопной версии. Внутри глав можно печатать шрифтами, листать книжки, играть со звуком и сохранять результат',
                'This longread is interactive and works best on desktop. Inside each chapter, you can type with the fonts, flip through books, play with sound, and save what you make',
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Глава 1 / Chapter 1 + first case: Taccuino di disegni (Figma Frame 3: 54:184–59:214) */}
      <section className="editorial-chapter" id="chapter-1" aria-labelledby="chapter-1-heading">
        <div className="editorial-chapter__intro">
          <p className="editorial-year-range" aria-label="1390 — 1845">
            <span>1390</span>
            <span>1845</span>
          </p>

          <div>
            <p className="editorial-eyebrow">{t('глава 1', 'chapter 1')}</p>
            <h2 className="editorial-heading" id="chapter-1-heading">
              {t('В основном тело', 'Mostly the body')}
            </h2>
          </div>
        </div>

        <article
          className="editorial-case__header-wrap"
          id="taccuino"
          aria-labelledby="taccuino-heading"
        >
          <header className="editorial-case__header">
            <p className="editorial-case__year">1390</p>
            <div className="editorial-case__meta">
              <h3 className="editorial-case__title" id="taccuino-heading">
                Taccuino di disegni
              </h3>
              <p className="editorial-case__author">
                {t('Джованнино де Грасси', "Giovannino de' Grassi")}
              </p>
              <div className="editorial-case__body">
                <p className="editorial-copy">
                  {t(
                    <>
                      За шестьдесят лет до печатного станка Гутенберга ломбардский художник и
                      архитектор Джованнино де Грасси вёл карманную рабочую тетрадь —{' '}
                      <em>taccuino</em> — с зарисовками для своей мастерской. На последних
                      разворотах пергамента там прячется целый алфавит из живых существ
                    </>,
                    <>
                      Sixty years before Gutenberg’s printing press, the Lombard painter and
                      architect Giovannino de&apos; Grassi kept a pocket sketchbook — a{' '}
                      <em>taccuino</em> — filled with studies for his workshop. Hidden on the final
                      parchment spreads is an entire alphabet made of living creatures
                    </>,
                  )}
                </p>
              </div>
            </div>
          </header>
        </article>

        <div className="editorial-case__visual-slot">
          <ExpandableMedia aspectRatio={1600 / 1063}>
            {({ isExpanded, toggle }) => (
              <HeightMapTilt
                imageSrc="/media/taccuino/book.png?v=4"
                depthSrc="/media/taccuino/depth.png?v=4"
                alt={t(
                  'Разворот рукописи Taccuino di disegni Джованнино де Грасси с алфавитом из зверей и людей (~1390)',
                  "Spread from Giovannino de' Grassi’s manuscript Taccuino di disegni with an alphabet made of animals and human figures (c. 1390)",
                )}
                aspectRatio={1600 / 1063}
                maxRotateY={2.4}
                maxRotateX={1.8}
                depthStrength={0.008}
                expanded={isExpanded}
                onToggleExpand={toggle}
              />
            )}
          </ExpandableMedia>
        </div>

        <MediaCaption sourceKey="taccuino" />
      </section>

      <ChampFleurySection />
      <LettresFantastiquesSection />
      <MenschenalphabetSection />
      <NovaAlphatiSection />
      <AlfabetoFiguratoSection />
      <ArchitectonischesSection />
      <AlphabetDiaboliqueSection />
      <GothiqueComposeeSection />
      <AlfabetoPittoricoSection />
      <RusticSection />
      <MetropolitainesSection />
      <AbecedaSection />
      <SuperVelozSection />
      <Cmc7Section />
      <GeminiComputerSection />
      <BodyTypeSection />
      <PingPongSection />
      <HistorySection />
      <SymbiosisSection />
      <OcclusionSection />
      <GoertekSection />
      <PhaseSection />
      <HyphaSection />
      <FungalSection />
      <ExposureSection />
      <SonicTypeSection />
      <PhonoSection />
      <RajolaSection />
      <LesOuvrieresSection />
      <PhylumSection />
      <SegmentorSection />
      <KinesicsSection />
      <VeneziaSection />
      <BerlinSection />
      <ConclusionSection />
      <CreditsSection />
    </div>
  );
}
