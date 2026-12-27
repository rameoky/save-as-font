export interface SourceLink {
  label: string;
  href: string;
}

export interface MediaSourceEntry {
  captionRu: string;
  captionEn: string;
  sources: SourceLink[];
}

/**
 * Centralized attribution registry for every visual material in the longread.
 * Each entry pairs a concise bilingual caption with direct primary-source links.
 */
export const MEDIA_SOURCES: Record<string, MediaSourceEntry> = {
  taccuino: {
    captionRu: 'Разворот рукописи Taccuino di disegni (~1390)',
    captionEn: 'Spread from Taccuino di disegni manuscript (~1390)',
    sources: [
      { label: 'Biblioteca Civica Angelo Mai', href: 'https://www.bibliotecamai.org/' },
    ],
  },
  'champ-fleury-spread': {
    captionRu: 'Развороты трактата Champ Fleury (Париж, 1529)',
    captionEn: 'Spreads from Champ Fleury treatise (Paris, 1529)',
    sources: [
      { label: 'Gallica BnF', href: 'https://gallica.bnf.fr/ark:/12148/bpt6k1095044c.image' },
    ],
  },
  'champ-fleury-cards': {
    captionRu: 'Гравюры пропорций букв и тела · Champ Fleury (1529)',
    captionEn: 'Woodcuts of letter and body proportions · Champ Fleury (1529)',
    sources: [
      { label: 'Gallica BnF', href: 'https://gallica.bnf.fr/ark:/12148/bpt6k1095044c.image' },
    ],
  },
  menschenalphabet: {
    captionRu: 'Лист гравюр Menschenalphabet (Нюрнберг, 1534)',
    captionEn: 'Woodcut sheet of Menschenalphabet (Nuremberg, 1534)',
    sources: [
      {
        label: 'Public Domain Review',
        href: 'https://publicdomainreview.org/collection/the-human-alphabet',
      },
      {
        label: 'Nuremberg Museum',
        href: 'https://www.nuremberg.museum/projects/show/1433-the-human-alphabet',
      },
    ],
  },
  'nova-alphati': {
    captionRu: 'Издание Nova Alphati Effictio (Франкфурт, 1595)',
    captionEn: 'Nova Alphati Effictio edition (Frankfurt, 1595)',
    sources: [{ label: 'The Met', href: 'https://www.metmuseum.org/' }],
  },
  'alfabeto-figurato': {
    captionRu: 'Лист офортов Alfabeto figurato (1632)',
    captionEn: 'Etched plate from Alfabeto figurato (1632)',
    sources: [
      { label: 'Books On Books', href: 'https://books-on-books.com/tag/anthon-beeke/' },
    ],
  },
  architectonisches: {
    captionRu: 'Альбом Architectonisches Alphabet (Швабах, 1773)',
    captionEn: 'Architectonisches Alphabet folio (Schwabach, 1773)',
    sources: [
      {
        label: 'Internet Archive',
        href: 'https://archive.org/details/bub_gb_SUBJAAAAcAAJ',
      },
    ],
  },
  'alphabet-diabolique': {
    captionRu: 'Литография Alphabet Diabolique (Страсбург, 1834–1835)',
    captionEn: 'Lithograph plate of Alphabet Diabolique (Strasbourg, 1834–1835)',
    sources: [{ label: 'Letterform Archive', href: 'https://letterformarchive.org/' }],
  },
  'gothique-composee': {
    captionRu: 'Листы Gothique Composée · Écritures anciennes (1834–1835)',
    captionEn: 'Plates from Gothique Composée · Écritures anciennes (1834–1835)',
    sources: [{ label: 'Letterform Archive', href: 'https://letterformarchive.org/' }],
  },
  'alfabeto-pittorico': {
    captionRu: 'Альбом Alfabeto pittorico (Болонья, 1839)',
    captionEn: 'Alfabeto pittorico folio (Bologna, 1839)',
    sources: [{ label: 'Luc Devroye', href: 'https://luc.devroye.org/italy.html' }],
  },
  'rustic-vinyl-1': {
    captionRu: 'Burning Spear — Man in the Hills (1976)',
    captionEn: 'Burning Spear — Man in the Hills (1976)',
    sources: [
      { label: 'Fonts In Use', href: 'https://fontsinuse.com/' },
      { label: 'Hoefler&Co', href: 'https://www.typography.com/blog/a-treasury-of-wood-type-online' },
    ],
  },
  'rustic-vinyl-2': {
    captionRu: 'Traffic — John Barleycorn Must Die (1970)',
    captionEn: 'Traffic — John Barleycorn Must Die (1970)',
    sources: [{ label: 'Fonts In Use', href: 'https://fontsinuse.com/' }],
  },
  'rustic-brochure': {
    captionRu: 'Образец деревянного наборного шрифта Rustic / Log Cabin (XIX в.)',
    captionEn: '19th-century wood type specimen of Rustic / Log Cabin',
    sources: [
      { label: 'Fonts In Use', href: 'https://fontsinuse.com/' },
      { label: 'Hoefler&Co', href: 'https://www.typography.com/blog/a-treasury-of-wood-type-online' },
    ],
  },
  'metropolitaines-sign': {
    captionRu: 'Вывеска парижского метро · Эктор Гимар (1900)',
    captionEn: 'Paris Métro entrance sign · Hector Guimard (1900)',
    sources: [
      { label: 'Fonts In Use', href: 'https://fontsinuse.com/typefaces/6883/metropolitaines' },
    ],
  },
  'metropolitaines-album': {
    captionRu: 'Каталог литья Fontes Artistiques (Сен-Дизье, 1907)',
    captionEn: 'Fontes Artistiques cast-iron catalog (Saint-Dizier, 1907)',
    sources: [
      { label: 'Fonts In Use', href: 'https://fontsinuse.com/typefaces/6883/metropolitaines' },
      { label: 'Luc Devroye', href: 'https://luc.devroye.org/fonts-43924.html' },
    ],
  },
  abeceda: {
    captionRu: 'Книга Abeceda · Карел Тейге, Витезслав Незвал, Милча Майерова (Прага, 1926)',
    captionEn: 'Abeceda book · Karel Teige, Vítězslav Nezval, Milča Mayerová (Prague, 1926)',
    sources: [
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
  'super-veloz': {
    captionRu: 'Книга Super-Veloz · Joan Trochut’s Modular Modernism (Letterform Archive Books)',
    captionEn: 'Super-Veloz · Joan Trochut’s Modular Modernism (Letterform Archive Books)',
    sources: [
      { label: 'superveloz.net', href: 'https://superveloz.net/' },
      { label: 'Letterform Archive', href: 'https://letterformarchive.org/shop/super-veloz/' },
      { label: 'Fonts In Use', href: 'https://fontsinuse.com/' },
    ],
  },
  'gemini-modern-graphics': {
    captionRu: 'Кит Мёргатройд — Modern Graphics (Studio Vista / Dutton, 1969)',
    captionEn: 'Keith Murgatroyd — Modern Graphics (Studio Vista / Dutton, 1969)',
    sources: [
      { label: 'Fonts In Use', href: 'https://fontsinuse.com/typefaces/35722/gemini-computer' },
    ],
  },
  'gemini-vinyl': {
    captionRu: 'Морт Гарсон — Music from Patch Cord Productions (переиздание, винил)',
    captionEn: 'Mort Garson — Music from Patch Cord Productions (vinyl reissue)',
    sources: [
      { label: 'Fonts In Use', href: 'https://fontsinuse.com/typefaces/35722/gemini-computer' },
    ],
  },
  'gemini-pubblicita': {
    captionRu: 'Ежегодник Pubblicità in Italia 1964–1965 (Милан)',
    captionEn: 'Pubblicità in Italia 1964–1965 annual (Milan)',
    sources: [
      { label: 'Fonts In Use', href: 'https://fontsinuse.com/typefaces/35722/gemini-computer' },
    ],
  },
  'body-type': {
    captionRu: 'Контакт-лист портфолио Kwadraat-Blad · Антон Беке, фото Геерт Койман (1970)',
    captionEn: 'Kwadraat-Blad contact sheet · Anthon Beeke, photos by Geert Kooiman (1970)',
    sources: [
      { label: 'Dutch Graphic Roots', href: 'https://www.dutchgraphicroots.nl/en/anthon-beeke-3/' },
      {
        label: 'Domus Archive',
        href: 'https://www.domusweb.it/en/from-the-archive/2023/07/03/tribute-to-anthon-beekes-famous-human-alphabet----from-domus-archive.html',
      },
    ],
  },
  pingpong: {
    captionRu: 'Образец алфавита Ping Pong · Эльжбета Кружиньская, фото Зенон Ренке (1974)',
    captionEn: 'Ping Pong alphabet specimen · Elżbieta Krużyńska, photos by Zenon Renke (1974)',
    sources: [
      { label: 'Typoteka.pl', href: 'https://typoteka.pl/en/typeface/ping-pong-nowy' },
      { label: 'Fonts In Use', href: 'https://fontsinuse.com/' },
    ],
  },
  symbiosis: {
    captionRu: 'Документация эксперимента Symbiosis · Йелте ван Аббема (2009)',
    captionEn: 'Symbiosis experiment documentation · Jelte van Abbema (2009)',
    sources: [
      {
        label: 'Dezeen',
        href: 'https://www.dezeen.com/2009/10/27/symbiosis-by-jelte-van-abbema/',
      },
    ],
  },
  occlusion: {
    captionRu: 'Фотографии процесса роста Occlusion Grotesque · Бьёрн Карманн (2015–2020)',
    captionEn: 'Growth process photography of Occlusion Grotesque · Bjørn Karmann (2015–2020)',
    sources: [{ label: 'bjoernkarmann.dk', href: 'https://bjoernkarmann.dk/' }],
  },
  goertek: {
    captionRu: 'Айдентика и акустическая типографика Goertek · Kontrapunkt / NDC (2017–2018)',
    captionEn: 'Goertek acoustic identity & typography · Kontrapunkt / NDC (2017–2018)',
    sources: [
      { label: '@kontrapunkt', href: 'https://www.instagram.com/kontrapunkt/' },
      { label: '@nippondesigncenter', href: 'https://www.instagram.com/nippondesigncenter/' },
    ],
  },
  fungal: {
    captionRu: 'Образцы вариативного шрифта Fungal · Рафаэль Бастид, Жереми Ланд (2022)',
    captionEn: 'Fungal variable font specimens · Raphaël Bastide, Jérémy Landes (2022)',
    sources: [
      {
        label: 'Velvetyne Type Foundry',
        href: 'https://www.instagram.com/velvetyne_type_foundry/',
      },
    ],
  },
  exposure: {
    captionRu: 'Спесимен Exposure · Федерико Парра Барриос / 205TF (2022)',
    captionEn: 'Exposure specimen · Federico Parra Barrios / 205TF (2022)',
    sources: [{ label: '205TF', href: 'https://www.instagram.com/205tf/' }],
  },
  phono: {
    captionRu: 'Документация проекта Phono · Пауль Эслаге, HAW Hamburg (2022)',
    captionEn: 'Phono project documentation · Paul Eslage, HAW Hamburg (2022)',
    sources: [{ label: 'phono.pauleslage.de', href: 'https://phono.pauleslage.de/info' }],
  },
  rajola: {
    captionRu: 'Образцы трафаретного шрифта Rajola® · ErrorErrorStudio (2024)',
    captionEn: 'Rajola® stencil typeface specimens · ErrorErrorStudio (2024)',
    sources: [
      { label: 'Typehelper', href: 'https://typehelper.com/category/features/stencil-en/' },
      { label: '@errorerror.studio', href: 'https://www.instagram.com/errorerror.studio/' },
    ],
  },
  ouvrieres: {
    captionRu: 'Спесимен Les Ouvrières · Лор Азизи / Velvetyne (2024)',
    captionEn: 'Les Ouvrières specimen · Laure Azizi / Velvetyne (2024)',
    sources: [
      { label: '@laureazz', href: 'https://www.instagram.com/laureazz/' },
      {
        label: 'Velvetyne Type Foundry',
        href: 'https://www.instagram.com/velvetyne_type_foundry/',
      },
    ],
  },
  phylum: {
    captionRu: 'Исследование и образцы Phylum · Бёрк Смитерс / Nightjar Type (2025)',
    captionEn: 'Phylum research & specimens · Burke Smithers / Nightjar Type (2025)',
    sources: [
      { label: 'nightjartype.xyz', href: 'https://nightjartype.xyz/' },
      {
        label: 'Medium',
        href: 'https://medium.com/@besmithers513/the-process-of-phylum-213dd1c75ca7',
      },
    ],
  },
  segmentor: {
    captionRu: 'Бэкстейдж и спесимен Segmentor · Мэлин Нямцу (KABK, 2025)',
    captionEn: 'Segmentor backstage & specimen · Mălin Neamțu (KABK, 2025)',
    sources: [{ label: 'malinneamtzu.com', href: 'https://malinneamtzu.com/segmentor/' }],
  },
  kinesics: {
    captionRu: 'Документация kinesics.regular · Женя Бережная / Omsky (2026)',
    captionEn: 'kinesics.regular documentation · Jane Berezhna / Omsky (2026)',
    sources: [
      { label: 'Behance', href: 'https://www.behance.net/omsky' },
      { label: '@jane.berezhna', href: 'https://www.instagram.com/jane.berezhna/' },
    ],
  },
  venezia: {
    captionRu: 'Фотографии и образцы Venezia · Vanök Regular / käik (2026)',
    captionEn: 'Venezia photography & specimens · Vanök Regular / käik (2026)',
    sources: [{ label: 'kaik.pictures', href: 'https://kaik.pictures/venezia-font' }],
  },
  berlin: {
    captionRu: 'Фотографии и образцы Berlin Font · Vanök Regular / käik (2026)',
    captionEn: 'Berlin Font photography & specimens · Vanök Regular / käik (2026)',
    sources: [{ label: 'kaik.pictures', href: 'https://kaik.pictures/projects' }],
  },
};
