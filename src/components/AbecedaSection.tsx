import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { Book3D, type Book3DCoverConfig, type Book3DSpread } from './Book3D';

const SPREAD_LABELS: ReadonlyArray<readonly [string, string]> = [
  ['Разворот A', 'Spread A'],
  ['Разворот B', 'Spread B'],
  ['Разворот C', 'Spread C'],
  ['Разворот D', 'Spread D'],
  ['Разворот E', 'Spread E'],
  ['Разворот F', 'Spread F'],
  ['Разворот g', 'Spread g'],
  ['Разворот H', 'Spread H'],
  ['Разворот I', 'Spread I'],
  ['Разворот JQ', 'Spread JQ'],
  ['Разворот K', 'Spread K'],
  ['Разворот L', 'Spread L'],
  ['Разворот M', 'Spread M'],
  ['Разворот N', 'Spread N'],
  ['Разворот O', 'Spread O'],
  ['Разворот P', 'Spread P'],
  ['Разворот R', 'Spread R'],
  ['Разворот S', 'Spread S'],
  ['Разворот T', 'Spread T'],
  ['Разворот U', 'Spread U'],
  ['Разворот V', 'Spread V'],
  ['Разворот W', 'Spread W'],
  ['Разворот X', 'Spread X'],
  ['Разворот Y', 'Spread Y'],
  ['Разворот Z', 'Spread Z'],
  ['Колофон', 'Colophon'],
  ['Библиография', 'Bibliography'],
];

export function AbecedaSection() {
  const { t } = useLanguage();

  const abecedaSpreads: Book3DSpread[] = useMemo(
    () =>
      SPREAD_LABELS.map(([ru, en], idx) => ({
        id: `abeceda-${String(idx + 1).padStart(2, '0')}`,
        label: t(ru, en),
        src: `/media/abeceda/${String(idx + 1).padStart(2, '0')}.webp`,
      })),
    [t],
  );

  const abecedaCover: Book3DCoverConfig = useMemo(
    () => ({
      frontSrc: '/media/abeceda/00.webp',
      frontLabel: t('Обложка · Abeceda (1926)', 'Cover · Abeceda (1926)'),
      boardColor: [0.36, 0.23, 0.16],
      paperEdgeColor: [0.90, 0.87, 0.81],
    }),
    [t],
  );

  return (
    <section className="editorial-case-block" id="abeceda" aria-labelledby="abeceda-heading">
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1926</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="abeceda-heading">
              Abeceda
            </h3>
            <p className="editorial-case__author">
              {t(
                'Карел Тейге, Витезслав Незвал, Милча Майерова, Карел Паспа',
                'Karel Teige, Vítězslav Nezval, Milča Mayerová, Karel Paspa',
              )}
            </p>
            <div className="editorial-case__body">
              <p className="editorial-copy">
                {t(
                  <>
                    В 1926 году в Праге участники авангардной группы <strong>Devětsil</strong>{' '}
                    собирают книгу-эксперимент. Поэт Витезслав Незвал пишет стихи про каждую букву,
                    танцовщица Милча Майерова повторяет их пластикой тела, фотограф Карел Паспа
                    фиксирует позы на камеру, а дизайнер Карел Тейге монтирует кадры с крупными
                    литерами и конструктивистской сеткой
                  </>,
                  <>
                    In 1926, members of the Prague avant-garde group <strong>Devětsil</strong> put
                    together an experimental book. Poet Vítězslav Nezval wrote verses for each
                    letter, dancer Milča Mayerová embodied them through posture and movement,
                    photographer Karel Paspa captured her poses on camera, and designer Karel Teige
                    assembled the shots with bold letterforms and a constructivist grid
                  </>,
                )}
              </p>
              <p className="editorial-copy">
                {t(
                  'Раньше телесные алфавиты рисовали и гравировали, а здесь в кадре впервые оказывается живой человек в движении',
                  'Earlier body alphabets were drawn and engraved; here, for the first time, a living human body in motion enters the frame',
                )}
              </p>
            </div>
          </div>
        </header>
      </div>

      <div className="editorial-case__book-col">
        <Book3D
          spreads={abecedaSpreads}
          cover={abecedaCover}
          initialCoverMode="open"
          initialSpread={1}
          spreadAspect={1.55}
          preloadIndices={[0, 1, 2, 26]}
          ariaLabel={t(
            'Интерактивная 3D-книга Abeceda (1926)',
            'Interactive 3D book Abeceda (1926)',
          )}
        />
      </div>

      <MediaCaption sourceKey="abeceda" />
    </section>
  );
}
