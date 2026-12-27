import { MediaCaption } from './MediaCaption';
import { useRef, useState, type ReactNode } from 'react';
import { Book3D, type Book3DSpread, type Book3DTargetRequest } from './Book3D';
import { useLanguage } from '../i18n/LanguageContext';

const ALFABETO_PITTORICO_SPREADS: Book3DSpread[] = [
  { id: '00_a_b', label: 'A · B', src: '/media/alfabeto-pittorico/00_a_b.webp' },
  { id: '01_c_d', label: 'C · D', src: '/media/alfabeto-pittorico/01_c_d.webp' },
  { id: '02_e_f', label: 'E · F', src: '/media/alfabeto-pittorico/02_e_f.webp' },
  { id: '03_g_h', label: 'G · H', src: '/media/alfabeto-pittorico/03_g_h.webp' },
  { id: '04_i_k', label: 'I · K', src: '/media/alfabeto-pittorico/04_i_k.webp' },
  { id: '05_l_m', label: 'L · M', src: '/media/alfabeto-pittorico/05_l_m.webp' },
  { id: '06_n_o', label: 'N · O', src: '/media/alfabeto-pittorico/06_n_o.webp' },
  { id: '07_p_q', label: 'P · Q', src: '/media/alfabeto-pittorico/07_p_q.webp' },
  { id: '08_r_s', label: 'R · S', src: '/media/alfabeto-pittorico/08_r_s.webp' },
  { id: '09_t_u', label: 'T · U', src: '/media/alfabeto-pittorico/09_t_u.webp' },
  { id: '10_v_x', label: 'V · X', src: '/media/alfabeto-pittorico/10_v_x.webp' },
  { id: '11_y_z', label: 'Y · Z', src: '/media/alfabeto-pittorico/11_y_z.webp' },
  { id: '12_ampersand', label: '&', src: '/media/alfabeto-pittorico/12_ampersand.webp' },
];

const PRELOAD_ALL_SPREADS = ALFABETO_PITTORICO_SPREADS.map((_, i) => i);

export function AlfabetoPittoricoSection() {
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
      id="alfabeto-pittorico"
      aria-labelledby="alfabeto-pittorico-heading"
    >
      {/* Header aligned to right case column */}
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1839</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="alfabeto-pittorico-heading">
              Alfabeto pittorico
            </h3>
            <p className="editorial-case__author">{t('Антонио Базоли', 'Antonio Basoli')}</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    'Болонский живописец и театральный декоратор Антонио Базоли сделал с архитектурной буквой шаг, противоположный Штейнгруберу. Вместо плоского чертежа сверху, глубокая сценическая перспектива в 25 литографиях',
                    'Bolognese painter and stage designer Antonio Basoli took the architectural letter in the opposite direction from Steingruber. Instead of a flat overhead plan, he built deep theatrical perspective across 25 lithographs',
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    <>
                      {renderSpreadRef(
                        0,
                        <>
                          Буква <strong>A</strong> вырастает в восточный пирамидальный павильон
                        </>,
                      )}{' '}
                      с подковообразной аркой, у подножия которого суетятся всадники и садовники;{' '}
                      {renderSpreadRef(
                        1,
                        <>
                          <strong>D</strong> превращается в полуразрушенный готический неф
                        </>,
                      )}{' '}
                      со сводами, барельефами и крошечными зрителями на переднем плане
                    </>,
                    <>
                      {renderSpreadRef(
                        0,
                        <>
                          The letter <strong>A</strong> rises as an Eastern pyramidal pavilion
                        </>,
                      )}{' '}
                      with a horseshoe arch, riders and gardeners bustling at its base;{' '}
                      {renderSpreadRef(
                        1,
                        <>
                          <strong>D</strong> becomes a ruined Gothic nave
                        </>,
                      )}{' '}
                      with vaulted ceilings, bas-reliefs, and tiny spectators in the foreground
                    </>,
                  )}
                </p>
              </div>

      <MediaCaption sourceKey="alfabeto-pittorico" />
            </div>
          </div>
        </header>
      </div>

      {/* Interactive WebGL 3D soft-paper landscape book in the right editorial column */}
      <div className="editorial-case__book-col">
        <Book3D
          spreads={ALFABETO_PITTORICO_SPREADS}
          initialSpread={0}
          spreadAspect={1600 / 633}
          targetRequest={targetRequest}
          preloadIndices={PRELOAD_ALL_SPREADS}
          ariaLabel={t(
            'Интерактивная 3D-книга Alfabeto pittorico (1839) Антонио Базоли',
            'Interactive 3D book Alfabeto pittorico (1839) by Antonio Basoli',
          )}
        />
      </div>
    </section>
  );
}
