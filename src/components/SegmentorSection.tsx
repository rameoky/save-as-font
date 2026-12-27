import { MediaCaption } from './MediaCaption';
import { useMemo } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { ExpandableLoopVideo } from './ExpandableLoopVideo';
import { SegmentorTester } from './SegmentorTester';
import { SpreadGallery, type SpreadGalleryItem } from './SpreadGallery';

export function SegmentorSection() {
  const { t } = useLanguage();

  const gallery = useMemo<SpreadGalleryItem[]>(
    () => [
      {
        id: 'seg-typeface',
        src: '/media/segmentor/03_typeface.webp',
        alt: t(
          'Образец системы Segmentor: пять начертаний от 01 до 05',
          'Specimen of the Segmentor system: five styles from 01 to 05',
        ),
        fit: 'contain',
        bgColor: '#e9e7e2',
      },
      {
        id: 'seg-ot',
        src: '/media/segmentor/04_ot_features.webp',
        alt: t(
          'Типографический набор и OpenType-функции Segmentor',
          'Typesetting sample and OpenType features of Segmentor',
        ),
        fit: 'contain',
        bgColor: '#e9e7e2',
      },
      {
        id: 'seg-masters',
        src: '/media/segmentor/06_all_masters.webp',
        alt: t(
          'Все 50 мастеров системы Segmentor: по 10 мастеров на каждое из 5 начертаний',
          'All 50 masters of the Segmentor system: 10 masters for each of the 5 styles',
        ),
        fit: 'contain',
        bgColor: '#e9e7e2',
      },
      {
        id: 'seg-styles',
        src: '/media/segmentor/07_all_styles.webp',
        alt: t(
          'Сравнение поведения пяти вариативных стилей 01–05 в движении',
          'Comparison of the five variable styles 01–05 in motion',
        ),
        fit: 'contain',
        bgColor: '#e9e7e2',
      },
      {
        id: 'seg-aalto',
        src: '/media/segmentor/aalto_p24.webp',
        alt: t(
          'Слайды лекции в Университете Аалто: сетка из квадратов, овалов и сегментов',
          'Aalto University lecture slides: a grid of squares, ovals, and segments',
        ),
        fit: 'contain',
        bgColor: '#e9e7e2',
      },
      {
        id: 'seg-live',
        src: '/media/segmentor/08_play_live.webp',
        alt: t(
          'Браузерный инструмент Segmentor для игры с клавиатуры и MIDI-контроллера',
          'Browser-based Segmentor instrument playable via keyboard and MIDI controller',
        ),
        fit: 'contain',
        bgColor: '#e9e7e2',
      },
      {
        id: 'seg-poster',
        src: '/media/segmentor/02_poster.webp',
        alt: t(
          'Шелкографический жёлтый постер Segmentor в кампусе KABK',
          'Yellow screen-printed Segmentor poster on the KABK campus',
        ),
        fit: 'contain',
        bgColor: '#e9e7e2',
      },
      {
        id: 'seg-exhibition',
        src: '/media/segmentor/12_exhibition_oyo9.webp',
        alt: t(
          'Экспозиция выпускного проекта Segmentor и барабанные палочки на подиуме',
          'Graduation exhibition display for Segmentor with drumsticks on a plinth',
        ),
        fit: 'contain',
        bgColor: '#e9e7e2',
      },
    ],
    [t],
  );

  const btsSpreads = useMemo<SpreadGalleryItem[]>(
    () => [
      {
        id: 'bts-01',
        src: '/media/segmentor/bts_01.webp',
        alt: t(
          'Мэлин Нямцу и Эрик ван Блокланд тестируют драм-пэд Roland SPD-SX Pro в студии KABK',
          'Mălin Neamțu and Erik van Blokland testing the Roland SPD-SX Pro drum pad in the KABK studio',
        ),
        fit: 'contain',
        bgColor: '#e9e7e2',
      },
      {
        id: 'bts-04',
        src: '/media/segmentor/bts_04.webp',
        alt: t(
          'Эскизы модульных сегментов на бумаге и исследование книги Нердингера',
          'Sketches of modular segments on paper alongside research into Nerdinger’s book',
        ),
        fit: 'contain',
        bgColor: '#e9e7e2',
      },
      {
        id: 'bts-08',
        src: '/media/segmentor/bts_08.webp',
        alt: t(
          'Промывка трафаретной рамы для жёлтого постера Segmentor в мастерской',
          'Washing out the silkscreen frame for the yellow Segmentor poster in the workshop',
        ),
        fit: 'contain',
        bgColor: '#e9e7e2',
      },
    ],
    [t],
  );

  return (
    <section
      className="editorial-case-block"
      id="segmentor"
      aria-labelledby="segmentor-heading"
    >
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">2025</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="segmentor-heading">
              Segmentor
            </h3>
            <p className="editorial-case__author">{t('Мэлин Нямцу', 'Mălin Neamțu')}</p>
            <div className="editorial-case__body">
              <div className="editorial-copy-stack" style={{ marginTop: 0 }}>
                <p className="editorial-copy">
                  {t(
                    <>
                      Мэлин Нямцу играет на барабанах. Для диплома в гаагской академии{' '}
                      <strong>KABK</strong> (Type and Media, 2025) он решил управлять шрифтом так же, как музыкой — с помощью электронного драм-пэда{' '}
                      <strong>Roland SPD-SX Pro</strong>
                    </>,
                    <>
                      Mălin Neamțu plays the drums. For his graduation project at The Hague’s{' '}
                      <strong>KABK</strong> (Type and Media, 2025), he set out to play type the same
                      way he plays music — with a <strong>Roland SPD-SX Pro</strong> electronic drum
                      pad
                    </>,
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    <>
                      У драм-пэда девять площадок, поэтому в каждом из пяти вариативных шрифтов{' '}
                      <strong>Segmentor</strong> ровно девять осей (AAAA–IIII, от 0 до 1000). Первые
                      три меняют весь шрифт целиком — вес и наклон, а остальные шесть двигают группы
                      геометрических сегментов: углы, прямые и диагонали. В сумме система включает
                      50 мастеров и 26 100 глифов — от базового 01 и шипастого глитчевого 02 до овального 03, скриптового 04 и электронного трафарета 05
                    </>,
                    <>
                      The drum pad has nine triggers, so each of the five <strong>Segmentor</strong>{' '}
                      variable fonts has exactly nine axes (AAAA–IIII, from 0 to 1000). The first
                      three shift the entire typeface — weight and slant — while the remaining six
                      move groups of geometric segments: corners, straights, and diagonals.
                      Altogether the system spans 50 masters and 26,100 glyphs — from the
                      foundational 01 and spiky glitch 02 to oval 03, script 04, and electronic
                      stencil 05
                    </>,
                  )}
                </p>
                <p className="editorial-copy">
                  {t(
                    <>
                      Каждый удар отправляет MIDI-ноту и силу нажатия (velocity): значение мгновенно
                      подскакивает и плавно затухает обратно к нулю, как звук барабана. Крутилка на
                      установке переключает начертания прямо во время лайва, а поверх браузера
                      через OBS ложатся шейдеры в <strong>TouchDesigner</strong>
                    </>,
                    <>
                      Each strike sends a MIDI note and velocity: the value spikes instantaneously
                      and smoothly decays back to zero, just like a drum hit. A knob on the kit
                      switches styles live mid-performance, while <strong>TouchDesigner</strong>{' '}
                      shaders layer over the browser via OBS
                    </>,
                  )}
                </p>
              </div>
            </div>
          </div>
        </header>
      </div>

      {/* Main Interactive Audio-Drum Sandbox (9 pads AAAA–IIII, styles 01–05, no download) */}
      <div className="editorial-case__full">
        <SegmentorTester />
      </div>

      {/* Follow-up editorial note on Erik van Blokland, Just van Rossum & Cyrillic teaser */}
      <div className="editorial-case__followup">
        <p className="editorial-copy">
          {t(
            <>
              Сделать первый тестовый шрифт и убрать задержку между ударом и анимацией Мэлину в
              Гааге помогали Эрик ван Блокланд и Юст ван Россум — авторы{' '}
              <strong>FF Beowolf</strong> (1990), с которого в конце Главы 2 началась генеративная
              типографика. Сейчас Мэлин работает над кириллицей для <strong>Segmentor-01</strong>, и её первые кадры вошли в этот выпуск
            </>,
            <>
              In The Hague, Erik van Blokland and Just van Rossum — the creators of{' '}
              <strong>FF Beowolf</strong> (1990), which kicked off generative typography at the end
              of Chapter 2 — helped Mălin build the first test font and eliminate latency between
              strike and animation. Mălin is now developing Cyrillic for{' '}
              <strong>Segmentor-01</strong>, and its earliest frames appear in this issue
            </>,
          )}
        </p>
      </div>

      {/* Merged Specimen, 50-Master System, Process & Exhibition SpreadGallery */}
      <figure className="editorial-case__spread">
        <SpreadGallery items={gallery} aspectRatio={16 / 9} />
      </figure>

      {/* Behind-the-Scenes Photos (no defense photo, laid out like standard editorial photos) */}
      <figure className="editorial-case__spread">
        <SpreadGallery items={btsSpreads} aspectRatio={3 / 4} />
      </figure>

      <MediaCaption sourceKey="segmentor" />

      {/* Continuous background looping videos (no native controls, no captions, fixed 32x32 sound button) */}
      <ExpandableLoopVideo
        src="/media/segmentor/Segmentor_process_glitch-test-drum-pad.mp4"
        aspectRatio={1280 / 828}
        label={t(
          'Тест глитч-начертания 02 Segmentor на драм-пэде',
          'Glitch style 02 test of Segmentor on the drum pad',
        )}
      />
      <ExpandableLoopVideo
        src="/media/segmentor/Segmentor-01_Cyrillic_demo.mp4"
        aspectRatio={16 / 9}
        label={t(
          'Тизер кириллицы для шрифта Segmentor-01',
          'Cyrillic teaser for the Segmentor-01 typeface',
        )}
      />
    </section>
  );
}
