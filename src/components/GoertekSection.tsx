import { MediaCaption } from './MediaCaption';
import { useLanguage } from '../i18n/LanguageContext';
import { ExpandableMedia } from './ExpandableMedia';
import { GoertekTester } from './GoertekTester';

export function GoertekSection() {
  const { t } = useLanguage();

  return (
    <section
      className="editorial-case-block"
      id="goertek"
      aria-labelledby="goertek-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2017</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="goertek-heading">
              Goertek
            </h3>
            <p className="editorial-case__author">Kontrapunkt, Nippon Design Center</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    'В 2017–2018 годах датская студия Kontrapunkt вместе с японским Nippon Design Center сделали звукочувствительный шрифт для китайского производителя акустики Goertek',
                    'In 2017–2018, Danish studio Kontrapunkt and Japan’s Nippon Design Center created a sound-reactive typeface for Chinese acoustics manufacturer Goertek',
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    'Вариативные буквы работают на экранах и в навигации R&D-центра компании в Циндао. Датчики ловят окружающий шум, и шрифт в реальном времени вибрирует — меняет толщину и размах штрихов вслед за громкостью и частотой звука',
                    'The variable letters run across screens and wayfinding inside the company’s R&D center in Qingdao. Sensors pick up ambient noise, making the type vibrate in real time—shifting stroke weight and amplitude with volume and frequency',
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      {/* Expandable specimen poster before interactive audio tester */}
      <figure className="editorial-case__spread">
        <ExpandableMedia aspectRatio={3000 / 3819.76}>
          {({ isExpanded, toggle }) => (
            <button
              type="button"
              className={`expandable-media__img-btn${isExpanded ? ' is-expanded' : ''}`}
              onClick={toggle}
              aria-expanded={isExpanded}
              aria-label={
                isExpanded
                  ? t('Свернуть спесимен Goertek', 'Collapse Goertek specimen')
                  : t('Увеличить спесимен Goertek', 'Expand Goertek specimen')
              }
            >
              <img
                src="/media/goertek/specimen.svg"
                alt={t(
                  'Спесимен шрифта Goertek (2017–2018): Light, Regular, Bold, Hard и Soft альтернативы',
                  'Goertek typeface specimen (2017–2018): Light, Regular, Bold, Hard, and Soft alternates',
                )}
                className="editorial-case__spread-img"
                loading="lazy"
                draggable={false}
              />
            </button>
          )}
        </ExpandableMedia>
      </figure>

      <MediaCaption sourceKey="goertek" />

      {/* Interactive audio-reactive Goertek tester (no font download) */}
      <div className="editorial-case__full">
        <GoertekTester />
      </div>
    </section>
  );
}
