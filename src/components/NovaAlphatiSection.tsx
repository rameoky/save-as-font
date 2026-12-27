import { MediaCaption } from './MediaCaption';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Book3D, type Book3DSpread, type Book3DTargetRequest } from './Book3D';
import { useLanguage } from '../i18n/LanguageContext';

const NOVA_ALPHATI_LETTERS: Array<[string, string]> = [
  ['02_a', 'A'],
  ['03_b', 'B'],
  ['04_c', 'C'],
  ['05_d', 'D'],
  ['06_e', 'E'],
  ['07_f', 'F'],
  ['08_g', 'G'],
  ['09_h', 'H'],
  ['10_i', 'I'],
  ['11_k', 'K'],
  ['12_l', 'L'],
  ['13_m', 'M'],
  ['14_n', 'N'],
  ['15_o', 'O'],
  ['16_p', 'P'],
  ['17_q', 'Q'],
  ['18_r', 'R'],
  ['19_s', 'S'],
  ['20_t', 'T'],
  ['21_v', 'V'],
  ['22_w', 'W'],
  ['23_x', 'X'],
  ['24_y', 'Y'],
  ['25_z', 'Z'],
];

// Preload A..Q spreads (2..17) once near viewport so B, C, D, E...P render crisply mid-flip
const LINKED_LETTER_INDICES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

export function NovaAlphatiSection() {
  const { lang, t } = useLanguage();
  const [targetRequest, setTargetRequest] = useState<Book3DTargetRequest | null>(null);
  const seqRef = useRef(0);

  const spreads = useMemo<Book3DSpread[]>(
    () => [
      {
        id: '00_title',
        label: t('Титул', 'Title'),
        src: '/media/nova-alphati/00_title.webp?v=2',
      },
      { id: '01_dedicatio', label: 'Dedicatio', src: '/media/nova-alphati/01_dedicatio.webp' },
      ...NOVA_ALPHATI_LETTERS.map(([id, letter]) => ({
        id,
        label: t(`Буква ${letter}`, `Letter ${letter}`),
        src: `/media/nova-alphati/${id}.webp`,
      })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang],
  );

  const openSpread = (spreadIndex: number) => {
    seqRef.current += 1;
    setTargetRequest({ index: spreadIndex, seq: seqRef.current });
  };

  const renderSpreadRef = (spreadIndex: number, children: ReactNode) => (
    <span
      className="editorial-card-ref"
      tabIndex={0}
      onMouseEnter={() => openSpread(spreadIndex)}
      onFocus={() => openSpread(spreadIndex)}
      onClick={() => openSpread(spreadIndex)}
    >
      {children}
    </span>
  );

  return (
    <section
      className="editorial-case-block"
      id="nova-alphati"
      aria-labelledby="nova-alphati-heading"
    >
      {/* Header aligned to right case column */}
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1595</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="nova-alphati-heading">
              Nova Alphati Effictio
            </h3>
            <p className="editorial-case__author">{t('Теодор де Бри', 'Theodor de Bry')}</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    'Издательская мастерская Теодора де Бри во Франкфурте превратила алфавит в гравированную энциклопедию живой и мифологической материи. Каждому знаку отводился целый разворот: слева — двуязычные стихи на латыни и немецком, справа — медная гравюра с прописной буквой, оплетённой органикой',
                    'Theodor de Bry’s Frankfurt workshop turned the alphabet into an engraved encyclopedia of living and mythological matter. Each sign got a full spread: bilingual verses in Latin and German on the left, and a copperplate engraving on the right showing a capital letter entangled in organic growth',
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    <>
                      {renderSpreadRef(
                        2,
                        <>
                          Сквозь перекладину <strong>A</strong> прорастает дерево
                        </>,
                      )}{' '}
                      с яблоками и корнями,{' '}
                      {renderSpreadRef(
                        7,
                        <>
                          на <strong>F</strong> распускаются цветы, садятся птицы
                        </>,
                      )}{' '}
                      и висит клешнями вверх речной рак, а{' '}
                      {renderSpreadRef(
                        17,
                        <>
                          на хвосте <strong>Q</strong> сатир удит рыбу
                        </>,
                      )}{' '}
                      среди виноградных гроздьев. Формально здесь ещё виден классический каркас
                      буквы, но живая материя уже отвоёвывает у него силуэт. Через четыре с лишним
                      века эта линия всплывёт снова — уже без гравёрного резца, в бактериях{' '}
                      <strong>Symbiosis</strong>, зарастающей коре{' '}
                      <strong>Occlusion Grotesque</strong> и грибнице <strong>Fungal</strong>
                    </>,
                    <>
                      {renderSpreadRef(
                        2,
                        <>
                          A tree grows right through the crossbar of <strong>A</strong>
                        </>,
                      )}{' '}
                      with apples and roots,{' '}
                      {renderSpreadRef(
                        7,
                        <>
                          flowers bloom and birds perch along <strong>F</strong>
                        </>,
                      )}{' '}
                      while a crayfish hangs upside down by its claws, and{' '}
                      {renderSpreadRef(
                        17,
                        <>
                          a satyr fishes from the tail of <strong>Q</strong>
                        </>,
                      )}{' '}
                      amid clusters of grapes. Technically, the classical skeleton of each letter is
                      still visible, yet living matter is already reclaiming its silhouette. More
                      than four centuries later, this lineage will resurface — without an engraver’s
                      burin — in the bacteria of <strong>Symbiosis</strong>, the overgrown bark of{' '}
                      <strong>Occlusion Grotesque</strong>, and the mycelium of{' '}
                      <strong>Fungal</strong>
                    </>,
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      {/* Interactive WebGL 3D soft-paper book in the right editorial column */}
      <div className="editorial-case__book-col">
        <Book3D
          spreads={spreads}
          initialSpread={1}
          targetRequest={targetRequest}
          preloadIndices={LINKED_LETTER_INDICES}
          ariaLabel={t(
            'Интерактивная 3D-книга Nova Alphati Effictio (1595) Теодора де Бри',
            'Interactive 3D book Nova Alphati Effictio (1595) by Theodor de Bry',
          )}
        />
      </div>

      <MediaCaption sourceKey="nova-alphati" />
    </section>
  );
}
