import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { SpreadGallery, type SpreadGalleryItem } from './SpreadGallery';

export function PhylumSection() {
  const { t } = useLanguage();

  const gallery = useMemo<SpreadGalleryItem[]>(
    () => [
      {
        id: 'phylum-petri',
        src: '/media/phylum/01_petri_variability.webp',
        alt: t(
          'Слизевик Physarum polycephalum в чашке Петри и демонстрация вариативных форм Phylum',
          'Slime mold Physarum polycephalum in a Petri dish alongside Phylum’s variable forms',
        ),
        fit: 'contain',
        bgColor: '#000000',
      },
      {
        id: 'phylum-charset',
        src: '/media/phylum/02_character_set.webp',
        alt: t(
          'Текущий набор знаков Phylum Display V.01',
          'Current character set of Phylum Display V.01',
        ),
        fit: 'contain',
        bgColor: '#ebebeb',
      },
      {
        id: 'phylum-waterfall',
        src: '/media/phylum/03_waterfall.webp',
        alt: t(
          'Вариативный водопад начертаний Phylum от спокойного контура к сплетению отростков',
          'Variable waterfall of Phylum styles moving from calm outlines to tangled tendrils',
        ),
        fit: 'contain',
        bgColor: '#7b8657',
      },
      {
        id: 'phylum-lettering',
        src: '/media/phylum/04_lettering.webp',
        alt: t(
          'Поиски акцидентного леттеринга и каллиграфических отростков Phylum',
          'Display lettering studies and calligraphic tendrils for Phylum',
        ),
        fit: 'contain',
        bgColor: '#ffffff',
      },
      {
        id: 'phylum-sketches',
        src: '/media/phylum/05_sketches.webp',
        alt: t(
          'Карандашные эскизы органических букв Phylum на точечной сетке',
          'Pencil sketches of organic Phylum letters on a dot grid',
        ),
        fit: 'contain',
        bgColor: '#e8e8e8',
      },
    ],
    [t],
  );

  return (
    <section
      className="editorial-case-block"
      id="phylum"
      aria-labelledby="phylum-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2025</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="phylum-heading">
              Phylum
            </h3>
            <p className="editorial-case__author">{t('Бёрк Смитерс', 'Burke Smithers')}</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    <>
                      Бёрк Смитерс из студии <strong>Nightjar Type</strong> вывел формы{' '}
                      <strong>Phylum</strong> из наблюдений за реальным слизевиком Physarum
                      polycephalum и лишайниками под микроскопом
                    </>,
                    <>
                      Burke Smithers of <strong>Nightjar Type</strong> derived the forms of{' '}
                      <strong>Phylum</strong> from observing live Physarum polycephalum slime mold
                      and lichens under a microscope
                    </>,
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    <>
                      Тонкие перетяжки, каплевидные утолщения и пористая сеть сосудов складываются в
                      живую органическую акциденцию. Эта линия тянется через всю книгу — от
                      гравированных плодов и зверей де Бри (1595) до бактерий{' '}
                      <strong>Symbiosis</strong> и грибницы <strong>Fungal</strong>
                    </>,
                    <>
                      Pinched necks, droplet-like swellings, and a porous network of vessels come
                      together into living organic display type. This thread runs through the entire
                      book — from de Bry’s engraved fruits and beasts (1595) to the bacteria of{' '}
                      <strong>Symbiosis</strong> and the mycelium of <strong>Fungal</strong>
                    </>,
                  )}
                </p>
              </div>

      <MediaCaption sourceKey="phylum" />
            </div>
          </div>
        </header>
      </div>

      <figure className="editorial-case__spread">
        <SpreadGallery items={gallery} aspectRatio={16 / 10} />
      </figure>
    </section>
  );
}
