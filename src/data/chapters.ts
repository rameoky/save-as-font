import type { Lang } from '../i18n/LanguageContext';

export interface LongreadCaseItem {
  id: string;
  label: string;
}

export interface LongreadChapter {
  id: string;
  label: string;
  labelRu: string;
  labelEn: string;
  title: string;
  titleRu: string;
  titleEn: string;
  period: string;
  items: LongreadCaseItem[];
}

export const LONGREAD_CHAPTERS: LongreadChapter[] = [
  {
    id: 'chapter-1',
    label: 'глава 1',
    labelRu: 'глава 1',
    labelEn: 'chapter 1',
    title: 'Тело, инструмент и дворец',
    titleRu: 'Тело, инструмент и дворец',
    titleEn: 'Body, Tool, and Palace',
    period: '~1390–1845',
    items: [
      { id: 'taccuino', label: 'Taccuino di disegni' },
      { id: 'champ-fleury', label: 'Champ Fleury' },
      { id: 'lettres-fantastiques', label: 'Lettres Fantastiques' },
      { id: 'menschenalphabet', label: 'Menschenalphabet' },
      { id: 'nova-alphati', label: 'Nova Alphati Effictio' },
      { id: 'alfabeto-figurato', label: 'Alfabeto figurato' },
      { id: 'architectonisches', label: 'Architectonisches Alphabet' },
      { id: 'alphabet-diabolique', label: 'Alphabet Diabolique' },
      { id: 'gothique-composee', label: 'Gothique Composée' },
      { id: 'alfabeto-pittorico', label: 'Alfabeto pittorico' },
      { id: 'rustic', label: 'Rustic' },
    ],
  },
  {
    id: 'chapter-2',
    label: 'глава 2',
    labelRu: 'глава 2',
    labelEn: 'chapter 2',
    title: 'Началась механика',
    titleRu: 'Началась механика',
    titleEn: 'Mechanics Begins',
    period: '1900–1974',
    items: [
      { id: 'metropolitaines', label: 'Metropolitaines' },
      { id: 'abeceda', label: 'Abeceda' },
      { id: 'super-veloz', label: 'Super-Veloz' },
      { id: 'cmc7', label: 'CMC-7' },
      { id: 'bd-geminis', label: 'Gemini Computer' },
      { id: 'body-type', label: 'Body Type' },
      { id: 'pingpong', label: 'Ping Pong' },
    ],
  },
  {
    id: 'chapter-3',
    label: 'глава 3',
    labelRu: 'глава 3',
    labelEn: 'chapter 3',
    title: 'Время и звук',
    titleRu: 'Время и звук',
    titleEn: 'Time and Sound',
    period: '2008–2020',
    items: [
      { id: 'history', label: 'History' },
      { id: 'symbiosis', label: 'Symbiosis' },
      { id: 'occlusion', label: 'Occlusion Grotesque' },
      { id: 'goertek', label: 'Goertek' },
      { id: 'phase', label: 'Phase' },
      { id: 'hypha', label: 'Hypha' },
    ],
  },
  {
    id: 'chapter-4',
    label: 'глава 4',
    labelRu: 'глава 4',
    labelEn: 'chapter 4',
    title: 'Круг замкнулся',
    titleRu: 'Круг замкнулся',
    titleEn: 'Full Circle',
    period: '2022–2026',
    items: [
      { id: 'fungal', label: 'Fungal' },
      { id: 'exposure', label: 'Exposure' },
      { id: 'sonictype', label: 'SONICTYPE' },
      { id: 'phono', label: 'Phono' },
      { id: 'rajola', label: 'Rajola®' },
      { id: 'ouvrieres', label: 'Les Ouvrières' },
      { id: 'phylum', label: 'Phylum' },
      { id: 'segmentor', label: 'Segmentor' },
      { id: 'kinesics', label: 'kinesics.regular' },
      { id: 'venezia', label: 'Venezia' },
      { id: 'berlin', label: 'Berlin Font' },
    ],
  },
];

export function getChapters(lang: Lang): LongreadChapter[] {
  return LONGREAD_CHAPTERS.map((chapter) => ({
    ...chapter,
    label: lang === 'ru' ? chapter.labelRu : chapter.labelEn,
    title: lang === 'ru' ? chapter.titleRu : chapter.titleEn,
  }));
}
