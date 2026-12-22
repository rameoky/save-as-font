import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type Lang = 'ru' | 'en';

const STORAGE_KEY = 'save-as-font-lang';

function getInitialLang(): Lang {
  if (typeof window === 'undefined') return 'ru';
  try {
    const param = new URLSearchParams(window.location.search).get('lang');
    if (param === 'ru' || param === 'en') return param;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'ru' || saved === 'en') return saved;
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return 'ru';
}

interface LanguageContextValue {
  lang: Lang;
  isRu: boolean;
  setLang: (next: Lang) => void;
  t: <T>(ru: T, en: T) => T;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'ru',
  isRu: true,
  setLang: () => {},
  t: (ru) => ru,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(getInitialLang);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === 'ru'
        ? 'Save as Font — Лонгрид | Käik'
        : 'Save as Font — Longread | Käik';
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute(
        'content',
        lang === 'ru'
          ? 'Интерактивный лонгрид Save as Font от Käik — исследование радикальной и экспериментальной типографики.'
          : 'Interactive longread Save as Font by Käik — an exploration of radical and experimental typography.',
      );
    }
  }, [lang]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      isRu: lang === 'ru',
      setLang,
      t: (ru, en) => (lang === 'ru' ? ru : en),
    }),
    [lang, setLang],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
