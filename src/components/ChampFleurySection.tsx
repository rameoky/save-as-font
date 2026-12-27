import { MediaCaption } from './MediaCaption';
import { useMemo, useState, type ReactNode } from 'react';
import { EngravingCards, type EngravingCardItem } from './EngravingCards';
import { SpreadGallery, type SpreadGalleryItem } from './SpreadGallery';
import { TypeTester } from './TypeTester';
import { useLanguage } from '../i18n/LanguageContext';

export function ChampFleurySection() {
  const { lang, t } = useLanguage();
  const [textHoverIndex, setTextHoverIndex] = useState<number | null>(null);

  const spreads = useMemo<SpreadGalleryItem[]>(
    () => [
      {
        id: 'spread-1',
        src: '/media/champ-fleury/spread.jpg',
        alt: t(
          'Разворот трактата Жоффруа Тори Champ Fleury (1529) с построением букв по сетке и пропорциям лица',
          'Spread from Geoffroy Tory’s treatise Champ Fleury (1529) showing letter construction on a grid and facial proportions',
        ),
      },
      {
        id: 'spread-2',
        src: '/media/champ-fleury/spread-2.avif',
        alt: t(
          'Разворот Champ Fleury с геометрическим построением антиквенных прописных букв',
          'Spread from Champ Fleury showing the geometric construction of Roman capital letters',
        ),
      },
      {
        id: 'spread-3',
        src: '/media/champ-fleury/spread-3.avif',
        alt: t(
          'Разворот Champ Fleury с гравюрами пропорций и алфавитными схемами',
          'Spread from Champ Fleury with engravings of human proportions and alphabetic diagrams',
        ),
      },
      {
        id: 'spread-4',
        src: '/media/champ-fleury/spread-4.avif',
        alt: t(
          'Разворот Champ Fleury с иллюстрациями построения букв по сетке',
          'Spread from Champ Fleury illustrating grid-based letter construction',
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang],
  );

  const engravings = useMemo<EngravingCardItem[]>(
    () => [
      {
        id: 'i-muses',
        src: '/media/champ-fleury/i-muses.png',
        title: 'Apollo & les neuf Muses',
        alt: t(
          'Гравюра буквы I с Аполлоном и девятью музами на сетке 10×10 из Champ Fleury',
          'Engraving of the letter I with Apollo and the nine Muses on a 10×10 grid from Champ Fleury',
        ),
      },
      {
        id: 'o-homme',
        src: '/media/champ-fleury/o-homme.png',
        title: 'L’Homme en O',
        alt: t(
          'Гравюра буквы O с вписанной фигурой человека из Champ Fleury',
          'Engraving of the letter O with an inscribed human figure from Champ Fleury',
        ),
      },
      {
        id: 'h-homme',
        src: '/media/champ-fleury/h-homme.png',
        title: 'L’Homme en H',
        alt: t(
          'Гравюра буквы H с фигурой человека и перекладиной на поясе из Champ Fleury',
          'Engraving of the letter H with a human figure whose waist aligns with the crossbar from Champ Fleury',
        ),
      },
      {
        id: 'l-longue',
        src: '/media/champ-fleury/l-longue.png',
        title: 'La Lettre Longue',
        alt: t(
          'Гравюра La Lettre Longue — буква L из человека и его падающей тени',
          'Engraving La Lettre Longue — the letter L formed by a standing man and his cast shadow',
        ),
      },
      {
        id: 'i-profile',
        src: '/media/champ-fleury/i-profile.png',
        title: 'Le I au visage humain',
        alt: t(
          'Гравюра буквы I с вписанным человеческим профилем на сетке 10×10',
          'Engraving of the letter I with an inscribed human profile on a 10×10 grid',
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang],
  );

  const renderRef = (cardIndex: number, children: ReactNode) => (
    <span
      className="editorial-card-ref"
      tabIndex={0}
      onMouseEnter={() => setTextHoverIndex(cardIndex)}
      onMouseLeave={() => setTextHoverIndex((prev) => (prev === cardIndex ? null : prev))}
      onFocus={() => setTextHoverIndex(cardIndex)}
      onBlur={() => setTextHoverIndex((prev) => (prev === cardIndex ? null : prev))}
    >
      {children}
    </span>
  );

  return (
    <section
      className="editorial-case-block"
      id="champ-fleury"
      aria-labelledby="champ-fleury-heading"
    >
      {/* Header aligned to right case column (x = 512..1170 on 1200px desktop) */}
      <div className="editorial-case__header-wrap editorial-case__header-wrap--flush">
        <header className="editorial-case__header">
          <p className="editorial-case__year">1529</p>
          <div className="editorial-case__meta">
            <h3 className="editorial-case__title" id="champ-fleury-heading">
              Champ Fleury
            </h3>
            <p className="editorial-case__author">{t('Жоффруа Тори', 'Geoffroy Tory')}</p>
            <div className="editorial-case__body">
              <p className="editorial-copy">
                {t(
                  <>
                    В 1529 году парижский гравёр, издатель и переводчик Жоффруа Тори выпустил{' '}
                    <strong>Champ Fleury</strong> («Цветущий луг») — книгу, которая навсегда
                    сменила интонацию разговора о буквах. Тори взял циркуль, линейку и первым в истории попытался доказать: антиквенная прописная буква устроена по тем же
                    законам, что и человеческое тело
                  </>,
                  <>
                    In 1529, the Parisian engraver, publisher, and translator Geoffroy Tory released{' '}
                    <strong>Champ Fleury</strong> (“The Flowery Field”) — a book that permanently
                    changed how people talked about letterforms. Armed with a compass and
                    straightedge, Tory became the first in history to argue that Roman capital
                    letters follow the same laws as the human body
                  </>,
                )}
              </p>
            </div>
          </div>
        </header>
      </div>

      {/* Historic spreads gallery with side preview selector and smooth in-flow expansion */}
      <figure className="editorial-case__spread">
        <SpreadGallery items={spreads} aspectRatio={1958 / 1474} />
      </figure>

      <MediaCaption sourceKey="champ-fleury-spread" />

      {/* Follow-up explanation: one cohesive active phrase per engraving (one-way: text -> card) */}
      <div className="editorial-case__followup">
        <p className="editorial-copy">
          {t(
            <>
              Вся система держится на квадратной сетке <strong>10×10</strong> и двух «материнских»
              буквах — <strong>I</strong> и <strong>O</strong>.{' '}
              {renderRef(0, <>Высота штриха <strong>I</strong> равна десяти модулям.</>)}{' '}
              Тори вписывает в сетку человеческий профиль и{' '}
              {renderRef(1, <>фигуру человека с раскинутыми руками внутри <strong>O</strong></>)} и{' '}
              {renderRef(2, <><strong>H</strong>, перекладина ложится точно на пояс.</>)}{' '}
              {renderRef(
                3,
                <>
                  В гравюре <strong>«La Lettre Longue»</strong> солнце в знаке Весов бросает луч под
                  45° на стоящего человека. Сам человек образует вертикаль буквы <strong>L</strong>,
                  а его падающая тень на земле — нижний горизонтальный штрих.
                </>,
              )}{' '}
              В ту же сетку вписывается {renderRef(4, <>человеческий профиль <strong>I</strong></>)}
            </>,
            <>
              The entire system rests on a <strong>10×10</strong> square grid and two “mother”
              letters — <strong>I</strong> and <strong>O</strong>.{' '}
              {renderRef(0, <>The stem height of <strong>I</strong> spans ten modules.</>)}{' '}
              Inside the grid, Tory inscribes a human profile along with{' '}
              {renderRef(1, <>a figure with outstretched arms inside <strong>O</strong></>)} and{' '}
              {renderRef(2, <><strong>H</strong>, with the crossbar falling right at the waist.</>)}{' '}
              {renderRef(
                3,
                <>
                  In the engraving <strong>“La Lettre Longue”</strong>, the sun in Libra casts a ray
                  at 45° across a standing man. The man forms the vertical stem of{' '}
                  <strong>L</strong>, and his shadow stretching across the ground becomes the
                  horizontal stroke.
                </>,
              )}{' '}
              The very same grid also frames{' '}
              {renderRef(4, <>a human profile inside <strong>I</strong></>)}
            </>,
          )}
        </p>
      </div>

      {/* 5 interactive magnetic-lift 3D engraving cards */}
      <div className="editorial-case__full">
        <EngravingCards items={engravings} externalActiveIndex={textHoverIndex} />
      </div>

      <MediaCaption sourceKey="champ-fleury-cards" align="full" />

      {/* Interactive Champ Fleury type tester with active Construction Grid (ss01) & direct download */}
      <div className="editorial-case__full">
        <TypeTester
          fontName="Champ Fleury"
          cssFontFamily="Title-ChampFleury"
          author={t('Жоффруа Тори', 'Geoffroy Tory')}
          downloadUrl="/fonts/title/ChampFleury-Regular.otf"
          downloadFilename="ChampFleury-Regular.otf"
          defaultText="Champ Fleury"
          defaultSize={88}
          copyright={t(
            'Champ Fleury, по гравюрам Жоффруа Тори, 1529',
            'Champ Fleury, after engravings by Geoffroy Tory, 1529',
          )}
          defaultTracking={-0.04}
          features={[
            {
              id: 'construction-grid',
              label: 'Construction Grid',
              featureTag: 'ss01',
              defaultEnabled: false,
            },
          ]}
          placeholder="TYPE IN LATIN A–Z"
        />
      </div>
    </section>
  );
}
