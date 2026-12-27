import { MediaCaption } from './MediaCaption';
import { useRef, useState, type ReactNode } from 'react';
import { Book3D, type Book3DSpread, type Book3DTargetRequest } from './Book3D';
import { TypeTester, type TypeTesterFeature } from './TypeTester';
import { useLanguage } from '../i18n/LanguageContext';

const ARCHITECTONISCHES_SPREADS: Book3DSpread[] = [
  { id: '00_a_a', label: 'Tab. I–II · A', src: '/media/architectonisches/00_a_a.webp' },
  { id: '01_b_c', label: 'Tab. III–IV · B, C', src: '/media/architectonisches/01_b_c.webp' },
  { id: '02_d_e', label: 'Tab. V–VI · D, E', src: '/media/architectonisches/02_d_e.webp' },
  { id: '03_f_g', label: 'Tab. VII–VIII · F, G', src: '/media/architectonisches/03_f_g.webp' },
  { id: '04_h_i', label: 'Tab. IX–X · H, I', src: '/media/architectonisches/04_h_i.webp' },
  { id: '05_k_l', label: 'Tab. XI–XII · K, L', src: '/media/architectonisches/05_k_l.webp' },
  { id: '06_m_m', label: 'Tab. XIII–XIV · M', src: '/media/architectonisches/06_m_m.webp' },
  { id: '07_n_o', label: 'Tab. XV–XVI · N, O', src: '/media/architectonisches/07_n_o.webp' },
  { id: '08_p_q', label: 'Tab. XVII–XVIII · P, Q', src: '/media/architectonisches/08_p_q.webp' },
  { id: '09_q_r', label: 'Tab. XIX–XX · Q, R', src: '/media/architectonisches/09_q_r.webp' },
  { id: '10_r_s', label: 'Tab. XXI–XXII · R, S', src: '/media/architectonisches/10_r_s.webp' },
  { id: '11_t_u', label: 'Tab. XXIII–XXIV · T, U', src: '/media/architectonisches/11_t_u.webp' },
  { id: '12_v_w', label: 'Tab. XXV–XXVI · V, W', src: '/media/architectonisches/12_v_w.webp' },
  { id: '13_x_x', label: 'Tab. XXVII–XXVIII · X', src: '/media/architectonisches/13_x_x.webp' },
  { id: '14_y_z', label: 'Tab. XXIX–XXX · Y, Z', src: '/media/architectonisches/14_y_z.webp' },
];

// Keep all 15 spreads warm in GPU cache once near viewport so multi-leaf flips to X/Z render crisply
const PRELOAD_ALL_SPREADS = ARCHITECTONISCHES_SPREADS.map((_, i) => i);

const ARCHITECTONISCHES_FEATURES: TypeTesterFeature[] = [
  {
    id: 'alternatives',
    label: 'Alternatives',
    featureTag: 'ss01',
    defaultEnabled: false,
  },
];

export function ArchitectonischesSection() {
  const { t } = useLanguage();
  const [targetRequest, setTargetRequest] = useState<Book3DTargetRequest | null>(null);
  const seqRef = useRef(0);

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
      id="architectonisches"
      aria-labelledby="architectonisches-heading"
    >
      {/* Header aligned to right case column */}
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1773</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="architectonisches-heading">
              Architectonisches Alphabet
            </h3>
            <p className="editorial-case__author">
              {t('Иоганн Давид Штейнгрубер', 'Johann David Steingruber')}
            </p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    'Придворный архитектор маркграфов Ансбахских Иоганн Давид Штейнгрубер издал альбом из 30 гравированных чертежей барочных дворцов, планы которых складываются в прописные буквы латинского алфавита',
                    'Court architect to the Margraves of Ansbach, Johann David Steingruber published an album of 30 engraved drawings of baroque palaces whose floor plans take the shape of uppercase Latin letters',
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    <>
                      Штейнгрубер проектирует полноценные резиденции с несущими стенами, анфиладами
                      залов, парадными лестницами, угловыми павильонами и симметрией фасадов. На
                      листе{' '}
                      {renderSpreadRef(
                        13,
                        <>
                          <strong>Tab. XVIII</strong> буква <strong>X</strong>
                        </>,
                      )}{' '}
                      расходится четырьмя крыльями из центрального восьмиугольного зала, а в{' '}
                      {renderSpreadRef(
                        14,
                        <>
                          <strong>Tab. XXX</strong> диагональ буквы <strong>Z</strong>
                        </>,
                      )}{' '}
                      перекинута через внутренний двор сводчатым переходом
                    </>,
                    <>
                      Steingruber designs full-fledged residences with load-bearing walls, enfilades
                      of halls, grand staircases, corner pavilions, and symmetrical facades. On
                      plate{' '}
                      {renderSpreadRef(
                        13,
                        <>
                          <strong>Tab. XVIII</strong>, the letter <strong>X</strong>
                        </>,
                      )}{' '}
                      spreads four wings from a central octagonal hall, while on{' '}
                      {renderSpreadRef(
                        14,
                        <>
                          <strong>Tab. XXX</strong>, the diagonal of <strong>Z</strong>
                        </>,
                      )}{' '}
                      spans an inner courtyard as a vaulted corridor
                    </>,
                  )}
                </p>
              </div>

      <MediaCaption sourceKey="architectonisches" />
            </div>
          </div>
        </header>
      </div>

      {/* Interactive WebGL 3D soft-paper book in the right editorial column */}
      <div className="editorial-case__book-col">
        <Book3D
          spreads={ARCHITECTONISCHES_SPREADS}
          initialSpread={0}
          targetRequest={targetRequest}
          preloadIndices={PRELOAD_ALL_SPREADS}
          ariaLabel={t(
            'Интерактивная 3D-книга Architectonisches Alphabet (1773) Иоганна Давида Штейнгрубера',
            'Interactive 3D book Architectonisches Alphabet (1773) by Johann David Steingruber',
          )}
        />
      </div>

      {/* Follow-up paragraph aligned to editorial text column */}
      <div className="editorial-case__followup">
        <p className="editorial-copy">
          {t(
            <>
              Ни один из этих дворцов так и не построили, зато сама идея здания глифа через двести
              пятьдесят лет отзовётся в модульной плитке <strong>Rajola</strong> и городских{' '}
              <strong>Venezia</strong> и <strong>Berlin</strong>
            </>,
            <>
              None of these palaces were ever built, yet the idea of a glyph-as-building would echo
              two hundred and fifty years later in the modular tiles of <strong>Rajola</strong> and
              the urban alphabets <strong>Venezia</strong> and <strong>Berlin</strong>
            </>,
          )}
        </p>
      </div>

      {/* Interactive Architectonisches Alphabet type tester */}
      <div className="editorial-case__full">
        <TypeTester
          fontName="Architectonisches Alphabet"
          cssFontFamily="Title-Architectonisches"
          author={t('Иоганн Давид Штейнгрубер', 'Johann David Steingruber')}
          downloadUrl="/fonts/title/ArchitectonischesAlphabet.otf"
          downloadFilename="ArchitectonischesAlphabet.otf"
          defaultText="Architectonisches"
          defaultSize={74}
          copyright={t(
            'Architectonisches Alphabet, по гравюрам И. Д. Штейнгрубера, 1773',
            'Architectonisches Alphabet, after engravings by J. D. Steingruber, 1773',
          )}
          defaultTracking={0}
          features={ARCHITECTONISCHES_FEATURES}
          placeholder="TYPE IN LATIN A–Z"
        />
      </div>
    </section>
  );
}
