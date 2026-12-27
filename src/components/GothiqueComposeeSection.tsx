import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { SpreadGallery, type SpreadGalleryItem } from './SpreadGallery';
import { useLanguage } from '../i18n/LanguageContext';

export function GothiqueComposeeSection() {
  const { lang, t } = useLanguage();

  const plates = useMemo<SpreadGalleryItem[]>(
    () => [
      {
        id: 'pl-34',
        src: '/media/gothique-composee/plate-1.webp',
        alt: t(
          'Хромолитография Жана Мидоля Gothique Composée, лист Pl. 34 (A–M, 1835)',
          'Jean Midolle’s chromolithograph Gothique Composée, plate Pl. 34 (A–M, 1835)',
        ),
      },
      {
        id: 'pl-35',
        src: '/media/gothique-composee/plate-2.webp',
        alt: t(
          'Хромолитография Жана Мидоля Gothique Composée, лист Pl. 35 (N–Z, 1835)',
          'Jean Midolle’s chromolithograph Gothique Composée, plate Pl. 35 (N–Z, 1835)',
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang],
  );

  return (
    <section
      className="editorial-case-block"
      id="gothique-composee"
      aria-labelledby="gothique-composee-heading"
    >
      {/* Header aligned to right case column */}
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1835</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="gothique-composee-heading">
              Gothique Composée
            </h3>
            <p className="editorial-case__author">{t('Жан Мидоль', 'Jean Midolle')}</p>
            <div className="editorial-case__body">
              <p className="editorial-copy">
                {t(
                  <>
                    Всего на несколько страниц раньше в том же альбоме Мидоль показывает другой
                    полюс романтизма — каменную архитектуру. На листах <strong>Pl. 34</strong> и{' '}
                    <strong>Pl. 35</strong> буквы собраны из стрельчатых витражей, розеток,
                    каменных ступеней, шпилей и горгулий
                  </>,
                  <>
                    Just a few pages earlier in the very same album, Midolle reveals the opposite
                    pole of Romanticism — stone architecture. Across plates <strong>Pl. 34</strong>{' '}
                    and <strong>Pl. 35</strong>, the letters are built from pointed stained-glass
                    windows, rose windows, stone steps, spires, and gargoyles
                  </>,
                )}
              </p>
            </div>

      <MediaCaption sourceKey="gothique-composee" />
          </div>
        </header>
      </div>

      {/* Interactive 2-plate gallery with side preview rail & in-flow expand */}
      <figure className="editorial-case__spread">
        <SpreadGallery items={plates} aspectRatio={1600 / 1235} />
      </figure>
    </section>
  );
}
