import type { MouseEvent } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import './CreditsSection.css';

interface CreditLink {
  label: string;
  href: string;
}

interface CreditEntry {
  name: string;
  yearRu: string;
  yearEn: string;
  authorRu: string;
  authorEn: string;
  sectionId?: string;
  links?: CreditLink[];
  extraText?: string;
}

interface CreditChapter {
  id: string;
  labelRu: string;
  labelEn: string;
  titleRu: string;
  titleEn: string;
  period: string;
  entries: CreditEntry[];
}

const CREDIT_CHAPTERS: CreditChapter[] = [
  {
    id: 'credits-ch1',
    labelRu: 'Глава 1',
    labelEn: 'Chapter 1',
    titleRu: 'В основном тело',
    titleEn: 'Mostly the body',
    period: '~1390–1845',
    entries: [
      {
        name: 'Taccuino di disegni',
        yearRu: '~1390',
        yearEn: '~1390',
        authorRu: 'Джованнино де Грасси',
        authorEn: "Giovannino de' Grassi",
        sectionId: 'taccuino',
        links: [{ label: 'Biblioteca Angelo Mai', href: 'https://www.bibliotecamai.org/' }],
      },
      {
        name: 'Champ Fleury + Lettres Fantastiques',
        yearRu: '1529',
        yearEn: '1529',
        authorRu: 'Жоффруа Тори',
        authorEn: 'Geoffroy Tory',
        sectionId: 'champ-fleury',
        links: [{ label: 'Gallica BnF', href: 'https://gallica.bnf.fr/ark:/12148/bpt6k1095044c.image' }],
      },
      {
        name: 'Menschenalphabet',
        yearRu: '1534; цифр. 1998',
        yearEn: '1534; dig. 1998',
        authorRu: 'Петер Флётнер (Инго Циммерманн, ingoFonts)',
        authorEn: 'Peter Flötner (Ingo Zimmermann, ingoFonts)',
        sectionId: 'menschenalphabet',
        links: [
          {
            label: 'Nuremberg Museum',
            href: 'https://www.nuremberg.museum/projects/show/1433-the-human-alphabet',
          },
          {
            label: 'Public Domain Review',
            href: 'https://publicdomainreview.org/collection/the-human-alphabet',
          },
        ],
      },
      {
        name: 'Nova Alphati Effictio',
        yearRu: '1595',
        yearEn: '1595',
        authorRu: 'Теодор де Бри (с сыновьями)',
        authorEn: 'Theodor de Bry (and sons)',
        sectionId: 'nova-alphati',
        links: [{ label: 'The Met', href: 'https://www.metmuseum.org/' }],
        extraText: '/ British Museum',
      },
      {
        name: 'Alfabeto figurato',
        yearRu: '1632',
        yearEn: '1632',
        authorRu: 'Джованни Баттиста Брачелли',
        authorEn: 'Giovanni Battista Bracelli',
        sectionId: 'alfabeto-figurato',
        links: [{ label: 'Books On Books', href: 'https://books-on-books.com/tag/anthon-beeke/' }],
      },
      {
        name: 'Architectonisches Alphabet',
        yearRu: '1773',
        yearEn: '1773',
        authorRu: 'Иоганн Давид Штейнгрубер',
        authorEn: 'Johann David Steingruber',
        sectionId: 'architectonisches',
        links: [{ label: 'Internet Archive', href: 'https://archive.org/details/bub_gb_SUBJAAAAcAAJ' }],
      },
      {
        name: 'Alphabet Diabolique',
        yearRu: '1834–1835',
        yearEn: '1834–1835',
        authorRu: 'Жан Мидоль',
        authorEn: 'Jean Midolle',
        sectionId: 'alphabet-diabolique',
        links: [{ label: 'Letterform Archive', href: 'https://letterformarchive.org/' }],
      },
      {
        name: 'Gothique Composée',
        yearRu: '1834–1835',
        yearEn: '1834–1835',
        authorRu: 'Жан Мидоль',
        authorEn: 'Jean Midolle',
        sectionId: 'gothique-composee',
        links: [{ label: 'Letterform Archive', href: 'https://letterformarchive.org/' }],
      },
      {
        name: 'Alfabeto pittorico',
        yearRu: '1839',
        yearEn: '1839',
        authorRu: 'Антонио Базоли',
        authorEn: 'Antonio Basoli',
        sectionId: 'alfabeto-pittorico',
        links: [{ label: 'Luc Devroye', href: 'https://luc.devroye.org/italy.html' }],
      },
      {
        name: 'Rustic / Log Cabin',
        yearRu: '1845',
        yearEn: '1845',
        authorRu: 'Vincent Figgins Foundry (Pinewood, Рик Мюллер, 1993)',
        authorEn: 'Vincent Figgins Foundry (Pinewood, Richard William Mueller, 1993)',
        sectionId: 'rustic',
        links: [
          { label: 'Fonts In Use', href: 'https://fontsinuse.com/' },
          {
            label: 'Hoefler&Co',
            href: 'https://www.typography.com/blog/a-treasury-of-wood-type-online',
          },
        ],
      },
    ],
  },
  {
    id: 'credits-ch2',
    labelRu: 'Глава 2',
    labelEn: 'Chapter 2',
    titleRu: 'XX век',
    titleEn: 'The 20th century',
    period: '1900–1990',
    entries: [
      {
        name: 'Metropolitaines',
        yearRu: '1900–1902; оцифр. 2001',
        yearEn: '1900–1902; dig. 2001',
        authorRu: 'Эктор Гимар',
        authorEn: 'Hector Guimard',
        sectionId: 'metropolitaines',
        links: [
          { label: 'Fonts In Use', href: 'https://fontsinuse.com/typefaces/6883/metropolitaines' },
          { label: 'Luc Devroye', href: 'https://luc.devroye.org/fonts-43924.html' },
        ],
      },
      {
        name: 'Abeceda',
        yearRu: '1926',
        yearEn: '1926',
        authorRu: 'Карел Тейге, Витезслав Незвал, Милча Майерова, Карел Паспа',
        authorEn: 'Karel Teige, Vítězslav Nezval, Milča Mayerová, Karel Paspa',
        sectionId: 'abeceda',
        links: [
          {
            label: "People's GD Archive",
            href: 'https://peoplesgdarchive.org/item/17524/abeceda-alphabet-by-karel-teige-karel-paspa-milca-mayerova-1926',
          },
          {
            label: 'Letterform Archive',
            href: 'https://letterformarchive.org/news/letterforms-humanforms/',
          },
        ],
      },
      {
        name: 'Super-Veloz',
        yearRu: '1942; оцифр. 2004',
        yearEn: '1942; dig. 2004',
        authorRu: 'Жоан Трошут (Андрю Балиус, Алекс Трошут)',
        authorEn: 'Joan Trochut (Andreu Balius, Alex Trochut)',
        sectionId: 'super-veloz',
        links: [
          { label: '@trochut', href: 'https://www.instagram.com/trochut/' },
          { label: 'superveloz.net', href: 'https://superveloz.net/' },
          { label: 'Fonts In Use', href: 'https://fontsinuse.com/' },
        ],
      },
      {
        name: 'CMC-7',
        yearRu: '1961',
        yearEn: '1961',
        authorRu: 'Compagnie des Machines Bull',
        authorEn: 'Compagnie des Machines Bull',
        sectionId: 'cmc7',
        links: [{ label: 'Fonts In Use', href: 'https://fontsinuse.com/typefaces/40403/cmc-7' }],
      },
      {
        name: 'Gemini Computer / Magnetic',
        yearRu: '1964–1966',
        yearEn: '1964–1966',
        authorRu: 'Франко Гриньяни (Filmotype)',
        authorEn: 'Franco Grignani (Filmotype)',
        sectionId: 'bd-geminis',
        links: [
          { label: 'Fonts In Use', href: 'https://fontsinuse.com/typefaces/35722/gemini-computer' },
        ],
      },
      {
        name: 'Alphabet / Body Type',
        yearRu: '1970',
        yearEn: '1970',
        authorRu: 'Антон Беке, фото Геерт Койман',
        authorEn: 'Anthon Beeke, photos by Geert Kooiman',
        sectionId: 'body-type',
        links: [
          {
            label: 'Dutch Graphic Roots',
            href: 'https://www.dutchgraphicroots.nl/en/anthon-beeke-3/',
          },
          {
            label: 'Domus',
            href: 'https://www.domusweb.it/en/from-the-archive/2023/07/03/tribute-to-anthon-beekes-famous-human-alphabet----from-domus-archive.html',
          },
        ],
      },
      {
        name: 'Ping Pong / Ping-Pong Nowy',
        yearRu: '1974; оцифр. 2022',
        yearEn: '1974; dig. 2022',
        authorRu: 'Эльжбета Кружиньская, фото Зенон Ренке (Capitalics)',
        authorEn: 'Elżbieta Krużyńska, photos by Zenon Renke (Capitalics)',
        sectionId: 'pingpong',
        links: [
          { label: '@capitalics', href: 'https://www.instagram.com/capitalics/' },
          { label: 'Typoteka.pl', href: 'https://typoteka.pl/en/typeface/ping-pong-nowy' },
          { label: 'Fonts In Use', href: 'https://fontsinuse.com/' },
        ],
      },
      {
        name: 'FF Beowolf',
        yearRu: '1990',
        yearEn: '1990',
        authorRu: 'Эрик ван Блокланд, Юст ван Россум (LettError)',
        authorEn: 'Erik van Blokland, Just van Rossum (LettError)',
        links: [
          { label: '@letterror', href: 'https://www.instagram.com/letterror/' },
          { label: 'Fonts In Use', href: 'https://fontsinuse.com/typefaces/10616/ltr-beowolf' },
        ],
      },
    ],
  },
  {
    id: 'credits-ch3',
    labelRu: 'Глава 3',
    labelEn: 'Chapter 3',
    titleRu: 'Время, живая материя и первый звук',
    titleEn: 'Time, living matter, and the first sound',
    period: '2008–2020',
    entries: [
      {
        name: 'History',
        yearRu: '2008; кир. 2013',
        yearEn: '2008; Cyr. 2013',
        authorRu: 'Питер Билак (Typotheque)',
        authorEn: 'Peter Biľak (Typotheque)',
        sectionId: 'history',
        links: [
          { label: '@typotheque', href: 'https://www.instagram.com/typotheque/' },
          { label: 'typotheque.com', href: 'https://www.typotheque.com/' },
        ],
      },
      {
        name: 'Symbiosis',
        yearRu: '2009',
        yearEn: '2009',
        authorRu: 'Йелте ван Аббема',
        authorEn: 'Jelte van Abbema',
        sectionId: 'symbiosis',
        links: [
          {
            label: 'Dezeen',
            href: 'https://www.dezeen.com/2009/10/27/symbiosis-by-jelte-van-abbema/',
          },
        ],
      },
      {
        name: 'Occlusion Grotesque',
        yearRu: '2015–2020',
        yearEn: '2015–2020',
        authorRu: 'Бьёрн Карманн',
        authorEn: 'Bjørn Karmann',
        sectionId: 'occlusion',
        links: [
          { label: '@bjoernkarmann', href: 'https://www.instagram.com/bjoernkarmann/' },
          { label: 'bjoernkarmann.dk', href: 'https://bjoernkarmann.dk/' },
        ],
      },
      {
        name: 'Goertek',
        yearRu: '2017–2018',
        yearEn: '2017–2018',
        authorRu: 'Kontrapunkt, Nippon Design Center',
        authorEn: 'Kontrapunkt, Nippon Design Center',
        sectionId: 'goertek',
        links: [
          { label: '@kontrapunkt', href: 'https://www.instagram.com/kontrapunkt/' },
          { label: '@nippondesigncenter', href: 'https://www.instagram.com/nippondesigncenter/' },
        ],
      },
      {
        name: 'Phase',
        yearRu: '2018',
        yearEn: '2018',
        authorRu: 'Элиас Ханцер (веб-инструмент — Флориан Зиа)',
        authorEn: 'Elias Hanzer (web tool by Florian Zia)',
        sectionId: 'phase',
        links: [
          { label: '@elias_hanzer', href: 'https://www.instagram.com/elias_hanzer/' },
          { label: 'eliashanzer.com/phase', href: 'http://eliashanzer.com/phase/' },
        ],
      },
      {
        name: 'Hypha',
        yearRu: '2020',
        yearEn: '2020',
        authorRu: 'Pentagram, Counterpoint Studio',
        authorEn: 'Pentagram, Counterpoint Studio',
        sectionId: 'hypha',
        links: [
          { label: '@pentagramdesign', href: 'https://www.instagram.com/pentagramdesign/' },
          { label: 'ctpt.co', href: 'https://ctpt.co/' },
        ],
      },
    ],
  },
  {
    id: 'credits-ch4',
    labelRu: 'Глава 4',
    labelEn: 'Chapter 4',
    titleRu: 'Эпоха осей и замыкание круга',
    titleEn: 'The era of axes and full circle',
    period: '2022–2026',
    entries: [
      {
        name: 'Fungal',
        yearRu: '2022',
        yearEn: '2022',
        authorRu: 'Рафаэль Бастид, Жереми Ланд (Velvetyne)',
        authorEn: 'Raphaël Bastide, Jérémy Landes (Velvetyne)',
        sectionId: 'fungal',
        links: [
          { label: '@raphaelbastide', href: 'https://www.instagram.com/raphaelbastide/' },
          { label: '@studiotriple_', href: 'https://www.instagram.com/studiotriple_/' },
          {
            label: '@velvetyne_type_foundry',
            href: 'https://www.instagram.com/velvetyne_type_foundry/',
          },
        ],
      },
      {
        name: 'Exposure',
        yearRu: '2022',
        yearEn: '2022',
        authorRu: 'Федерико Парра Барриос (205TF)',
        authorEn: 'Federico Parra Barrios (205TF)',
        sectionId: 'exposure',
        links: [
          {
            label: '@federicoparrabarrios',
            href: 'https://www.instagram.com/federicoparrabarrios/',
          },
          { label: '@205tf', href: 'https://www.instagram.com/205tf/' },
        ],
      },
      {
        name: 'SONICTYPE',
        yearRu: '2022',
        yearEn: '2022',
        authorRu: 'Джейк Ричардсон',
        authorEn: 'Jake Richardson',
        sectionId: 'sonictype',
        links: [
          { label: '@jake.richardson__', href: 'https://www.instagram.com/jake.richardson__/' },
          { label: 'jakerichardson.uk', href: 'https://jakerichardson.uk/SONICTYPE' },
        ],
      },
      {
        name: 'Phono',
        yearRu: '2022',
        yearEn: '2022',
        authorRu: 'Пауль Эслаге (HAW Hamburg)',
        authorEn: 'Paul Eslage (HAW Hamburg)',
        sectionId: 'phono',
        links: [
          { label: '@pauleslage', href: 'https://www.instagram.com/pauleslage/' },
          { label: 'phono.pauleslage.de', href: 'https://phono.pauleslage.de/info' },
        ],
      },
      {
        name: 'Rajola®',
        yearRu: '2024',
        yearEn: '2024',
        authorRu: 'ErrorErrorStudio',
        authorEn: 'ErrorErrorStudio',
        sectionId: 'rajola',
        links: [
          { label: '@errorerror.studio', href: 'https://www.instagram.com/errorerror.studio/' },
          { label: 'Typehelper', href: 'https://typehelper.com/category/features/stencil-en/' },
        ],
      },
      {
        name: 'Les Ouvrières',
        yearRu: '2024',
        yearEn: '2024',
        authorRu: 'Лор Азизи (Velvetyne)',
        authorEn: 'Laure Azizi (Velvetyne)',
        sectionId: 'ouvrieres',
        links: [
          { label: '@laureazz', href: 'https://www.instagram.com/laureazz/' },
          {
            label: '@velvetyne_type_foundry',
            href: 'https://www.instagram.com/velvetyne_type_foundry/',
          },
        ],
      },
      {
        name: 'Phylum',
        yearRu: '2025',
        yearEn: '2025',
        authorRu: 'Бёрк Смитерс (Nightjar Type)',
        authorEn: 'Burke Smithers (Nightjar Type)',
        sectionId: 'phylum',
        links: [
          { label: '@burkesmithers', href: 'https://www.instagram.com/burkesmithers/' },
          { label: 'nightjartype.xyz', href: 'https://nightjartype.xyz/' },
          {
            label: 'Medium',
            href: 'https://medium.com/@besmithers513/the-process-of-phylum-213dd1c75ca7',
          },
        ],
      },
      {
        name: 'Segmentor',
        yearRu: '2025',
        yearEn: '2025',
        authorRu: 'Мэлин Нямцу (KABK, TDC72 Gold 2026)',
        authorEn: 'Mălin Neamțu (KABK, TDC72 Gold 2026)',
        sectionId: 'segmentor',
        links: [
          { label: '@malin.neamtzu', href: 'https://www.instagram.com/malin.neamtzu/' },
          { label: 'malinneamtzu.com', href: 'https://malinneamtzu.com/segmentor/' },
        ],
      },
      {
        name: 'kinesics.regular',
        yearRu: '2026',
        yearEn: '2026',
        authorRu: 'Женя Бережная (Omsky, Tokyo TDC Prize 2026)',
        authorEn: 'Jane Berezhna (Omsky, Tokyo TDC Prize 2026)',
        sectionId: 'kinesics',
        links: [
          { label: '@jane.berezhna', href: 'https://www.instagram.com/jane.berezhna/' },
          { label: '@o_m_s_k_y', href: 'https://www.instagram.com/o_m_s_k_y/' },
          { label: 'Behance', href: 'https://www.behance.net/omsky' },
        ],
      },
      {
        name: 'Venezia',
        yearRu: 'Июнь 2026',
        yearEn: 'June 2026',
        authorRu: 'Vanök Regular',
        authorEn: 'Vanök Regular',
        sectionId: 'venezia',
        links: [
          { label: '@vanok.regular', href: 'https://www.instagram.com/vanok.regular/' },
          { label: '@kaik.pictures', href: 'https://www.instagram.com/kaik.pictures/' },
          { label: 'kaik.pictures', href: 'https://kaik.pictures/venezia-font' },
        ],
      },
      {
        name: 'Berlin Font',
        yearRu: 'Октябрь 2026',
        yearEn: 'October 2026',
        authorRu: 'Vanök Regular',
        authorEn: 'Vanök Regular',
        sectionId: 'berlin',
        links: [
          { label: '@vanok.regular', href: 'https://www.instagram.com/vanok.regular/' },
          { label: '@kaik.pictures', href: 'https://www.instagram.com/kaik.pictures/' },
          { label: 'kaik.pictures', href: 'https://kaik.pictures/projects' },
        ],
      },
    ],
  },
];

function handleJump(e: MouseEvent<HTMLAnchorElement>, sectionId: string) {
  const target = document.getElementById(sectionId);
  if (!target) return;
  e.preventDefault();
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const top = target.getBoundingClientRect().top + window.scrollY - 104;
  window.scrollTo({
    top: Math.max(0, top),
    behavior: reducedMotion ? 'auto' : 'smooth',
  });
}

export function CreditsSection() {
  const { t } = useLanguage();

  return (
    <footer className="credits" id="credits" aria-labelledby="sources-heading">
      {/* Sources — dense left-aligned 2-column grid */}
      <section className="credits__section" aria-labelledby="sources-heading">
        <h2 className="editorial-heading credits__heading" id="sources-heading">
          {t('Источники', 'Sources')}
        </h2>

        <div className="credits__chapters">
          {CREDIT_CHAPTERS.map((chapter) => (
            <div key={chapter.id} className="credits__chapter">
              <div className="credits__chapter-head">
                <span className="credits__chapter-label">
                  {t(chapter.labelRu, chapter.labelEn)}
                </span>
                <span className="credits__chapter-period">{chapter.period}</span>
                <h3 className="credits__chapter-title">
                  {t(chapter.titleRu, chapter.titleEn)}
                </h3>
              </div>

              <ul className="credits__list">
                {chapter.entries.map((entry) => (
                  <li key={`${chapter.id}-${entry.name}`} className="credits__item">
                    <div className="credits__item-row">
                      {entry.sectionId ? (
                        <a
                          href={`#${entry.sectionId}`}
                          className="credits__item-name is-link"
                          onClick={(e) => handleJump(e, entry.sectionId!)}
                        >
                          {entry.name}
                        </a>
                      ) : (
                        <span className="credits__item-name">{entry.name}</span>
                      )}
                      <span className="credits__item-year">
                        {t(entry.yearRu, entry.yearEn)}
                      </span>
                    </div>

                    <p className="credits__item-author">
                      {t(entry.authorRu, entry.authorEn)}
                    </p>

                    {entry.links && entry.links.length > 0 && (
                      <div className="credits__links">
                        {entry.links.map((link) => (
                          <a
                            key={`${entry.name}-${link.href}`}
                            href={link.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="credits__link-pill"
                          >
                            <span>{link.label}</span>
                            <span className="credits__link-arrow" aria-hidden="true">
                              ↗
                            </span>
                          </a>
                        ))}
                        {entry.extraText && (
                          <span className="credits__link-extra">{entry.extraText}</span>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Special Thanks — separate top-level heading matching Sources */}
      <section className="credits__section credits__thanks-section" aria-labelledby="thanks-heading">
        <h2 className="editorial-heading credits__heading" id="thanks-heading">
          {t('Специальное спасибо', 'Special Thanks')}
        </h2>

        <div className="credits__thanks-list">
          <p className="credits__thanks-item">
            <strong>
              <a
                href="https://malinneamtzu.com/segmentor/"
                target="_blank"
                rel="noopener noreferrer"
                className="credits__inline-link"
              >
                {t('Мэлину Нямцу (Mălin Neamțu)', 'Mălin Neamțu')} ↗
              </a>
            </strong>{' '}
            (
            <a
              href="https://www.instagram.com/malin.neamtzu/"
              target="_blank"
              rel="noopener noreferrer"
              className="credits__inline-link"
            >
              @malin.neamtzu
            </a>
            ){' '}
            {t(
              '— за эксклюзивные триал-файлы Segmentor, подробные заметки о процессе, видео с бэкстейджа и первый взгляд на ещё не вышедшую кириллицу Segmentor-01',
              '— for exclusive Segmentor trial files, detailed process notes, behind-the-scenes videos, and an early look at the unreleased Segmentor-01 Cyrillic',
            )}
          </p>

          <p className="credits__thanks-item">
            <strong>
              {t('Команде käik', 'The käik team')} (
              <a
                href="https://kaik.pictures"
                target="_blank"
                rel="noopener noreferrer"
                className="credits__inline-link"
              >
                kaik.pictures ↗
              </a>
              )
            </strong>{' '} — {t('Ване', 'Vanya')} (
            <a
              href="https://www.instagram.com/vanok.regular/"
              target="_blank"
              rel="noopener noreferrer"
              className="credits__inline-link"
            >
              @vanok.regular
            </a>
            ){' '}
            {t('и Ивану Верлатому', 'and Ivan Verlaty')} (
            <a
              href="https://www.instagram.com/bookcoverhunter/"
              target="_blank"
              rel="noopener noreferrer"
              className="credits__inline-link"
            >
              @bookcoverhunter
            </a>
            ){' '}
            {t(
              '— за партнёрство, материалы по Venezia и Berlin Font и вдохновение, с которого вообще начался этот проект',
              '— for the partnership, materials for Venezia and Berlin Font, and the inspiration that sparked this entire project',
            )}
          </p>

          <p className="credits__thanks-item">
            <strong>
              <a
                href="https://www.instagram.com/velvetyne_type_foundry/"
                target="_blank"
                rel="noopener noreferrer"
                className="credits__inline-link"
              >
                Velvetyne Type Foundry ↗
              </a>
            </strong>{' '}
            {t(
              '(Рафаэль Бастид, Жереми Ланд, Лор Азизи) и независимым дизайнерам открытых шрифтов — за возможность встроить живые экспериментальные шрифты прямо на страницу',
              '(Raphaël Bastide, Jérémy Landes, Laure Azizi) and independent open-source type designers — for making it possible to embed live experimental fonts right on the page',
            )}
          </p>

          <p className="credits__thanks-item">
            <strong>{t('Открытым библиотекам и архивам', 'Open libraries and archives')}</strong>:{' '}
            <a
              href="https://fontsinuse.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="credits__inline-link"
            >
              Fonts In Use ↗
            </a>
            ,{' '}
            {t(
              'Gallica (BnF), British Museum, Biblioteca Civica Angelo Mai, Letterform Archive, Typoteka.pl, Public Domain Review, Internet Archive и Люку Девруа — за доступ к первоисточникам XIV–XX веков',
              'Gallica (BnF), British Museum, Biblioteca Civica Angelo Mai, Letterform Archive, Typoteka.pl, Public Domain Review, Internet Archive, and Luc Devroye — for access to primary sources from the 14th–20th centuries',
            )}
          </p>

          <p className="credits__thanks-item">
            <strong>{t('Школе дизайна НИУ ВШЭ', 'HSE Art and Design School')}</strong>{' '}
            {t(
              'и преподавателям — за поддержку проекта и свободу экспериментировать',
              'and faculty — for supporting the project and giving room to experiment',
            )}
          </p>
        </div>
      </section>
    </footer>
  );
}
