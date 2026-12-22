import { useLanguage } from '../i18n/LanguageContext';
import { HyphaTester } from './HyphaTester';

export function HyphaSection() {
  const { t } = useLanguage();

  return (
    <section
      className="editorial-case-block"
      id="hypha"
      aria-labelledby="hypha-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2020</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="hypha-heading">
              Hypha
            </h3>
            <p className="editorial-case__author">
              {t('Pentagram и Counterpoint Studio', 'Pentagram and Counterpoint Studio')}
            </p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    'В 2020 году студии Pentagram и Counterpoint Studio сделали генеративный инструмент Hypha для выставки Mushrooms: The Art, Design and Future of Fungi в лондонском Somerset House',
                    'In 2020, Pentagram and Counterpoint Studio built Hypha—a generative tool for the exhibition Mushrooms: The Art, Design and Future of Fungi at Somerset House in London',
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'Морфогенетический алгоритм симулирует рост грибного мицелия: из базовых очертаний буквы во все стороны прорастают и ветвятся тонкие нити. Биология, которую Йелте ван Аббема и Бьёрн Карманн выращивали годами вживую, здесь впервые целиком переезжает в быстрый цифровой алгоритм',
                    'A morphogenetic algorithm simulates the growth of fungal mycelium, sprouting and branching delicate filaments outward from each letter’s base contour. Biology that Jelte van Abbema and Bjørn Karmann spent years cultivating by hand moves entirely into a fast digital algorithm',
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      {/* Optimized 3D generative mycelium generator */}
      <div className="editorial-case__full">
        <HyphaTester />
      </div>
    </section>
  );
}
