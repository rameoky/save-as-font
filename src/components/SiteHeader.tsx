import { useState } from 'react';
import arrowRight from '../assets/arrow-right.svg';
import { useLanguage } from '../i18n/LanguageContext';
import './SiteHeader.css';

interface NavItem {
  label: string;
  href: string;
}

const CENTER_NAV_ITEMS: NavItem[] = [
  { label: 'Education', href: '#education' },
  { label: 'Projects', href: '#projects' },
  { label: 'Tools', href: '#tools' },
  { label: 'Community', href: '#community' },
];

const RIGHT_NAV_ITEM: NavItem = {
  label: 'Information',
  href: '#information',
};

export function SiteHeader() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { lang, setLang, t } = useLanguage();

  return (
    <header className="site-header" id="top">
      <div className="site-header__bar">
        <div className="site-header__left">
          <a href="#top" className="site-header__brand">
            <span className="site-header__brand-text">
              <span className="site-header__brand-name">Käik:</span>{' '}
              <span className="site-header__brand-tagline">we make cool stuff</span>
              {'\u00A0'}
            </span>
            <span className="site-header__brand-arrow" aria-hidden="true">
              <img src={arrowRight} alt="" width={22} height={21} />
            </span>
          </a>
        </div>

        <nav className="site-header__nav" aria-label={t('Основная навигация', 'Main navigation')}>
          {CENTER_NAV_ITEMS.map((item) => (
            <a key={item.label} href={item.href} className="site-header__link">
              {item.label}
            </a>
          ))}
        </nav>

        <div className="site-header__right">
          <div
            className="site-header__lang"
            role="group"
            aria-label={t('Переключение языка', 'Language switch')}
          >
            <button
              type="button"
              className={`site-header__lang-btn${lang === 'ru' ? ' is-active' : ''}`}
              aria-pressed={lang === 'ru'}
              onClick={() => setLang('ru')}
            >
              RU
            </button>
            <button
              type="button"
              className={`site-header__lang-btn${lang === 'en' ? ' is-active' : ''}`}
              aria-pressed={lang === 'en'}
              onClick={() => setLang('en')}
            >
              EN
            </button>
          </div>
          <a href={RIGHT_NAV_ITEM.href} className="site-header__link">
            {RIGHT_NAV_ITEM.label}
          </a>
        </div>

        <button
          type="button"
          className="site-header__menu-toggle"
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-site-nav"
          aria-label={
            mobileMenuOpen
              ? t('Закрыть меню', 'Close menu')
              : t('Открыть меню', 'Open menu')
          }
          onClick={() => setMobileMenuOpen((prev) => !prev)}
        >
          <span className="site-header__menu-icon" aria-hidden="true">
            <span />
            <span />
          </span>
        </button>
      </div>

      <nav
        id="mobile-site-nav"
        className={`site-header__mobile-drawer${mobileMenuOpen ? ' is-open' : ''}`}
        aria-label={t('Мобильная навигация', 'Mobile navigation')}
      >
        {[...CENTER_NAV_ITEMS, RIGHT_NAV_ITEM].map((item) => (
          <a
            key={item.label}
            href={item.href}
            className="site-header__mobile-link"
            onClick={() => setMobileMenuOpen(false)}
          >
            {item.label}
          </a>
        ))}
        <div
          className="site-header__lang site-header__lang--mobile"
          role="group"
          aria-label={t('Переключение языка', 'Language switch')}
        >
          <button
            type="button"
            className={`site-header__lang-btn${lang === 'ru' ? ' is-active' : ''}`}
            aria-pressed={lang === 'ru'}
            onClick={() => {
              setLang('ru');
              setMobileMenuOpen(false);
            }}
          >
            RU
          </button>
          <button
            type="button"
            className={`site-header__lang-btn${lang === 'en' ? ' is-active' : ''}`}
            aria-pressed={lang === 'en'}
            onClick={() => {
              setLang('en');
              setMobileMenuOpen(false);
            }}
          >
            EN
          </button>
        </div>
      </nav>
    </header>
  );
}
