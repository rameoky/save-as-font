import { useLanguage } from '../i18n/LanguageContext';
import { MEDIA_SOURCES } from '../data/mediaSources';

interface MediaCaptionProps {
  sourceKey: keyof typeof MEDIA_SOURCES;
  /** 'col' aligns to right 658fr column (default); 'full' spans full editorial width; 'inline' stays inside its parent wrapper */
  align?: 'col' | 'full' | 'inline';
}

export function MediaCaption({ sourceKey, align = 'col' }: MediaCaptionProps) {
  const { t } = useLanguage();
  const entry = MEDIA_SOURCES[sourceKey];
  if (!entry) return null;

  const alignClass =
    align === 'full'
      ? ' media-caption--full'
      : align === 'inline'
        ? ' media-caption--inline'
        : ' media-caption--col';

  return (
    <p className={`media-caption${alignClass}`}>
      <span className="media-caption__text">{t(entry.captionRu, entry.captionEn)}</span>
      <span className="media-caption__sep" aria-hidden="true">
        ·
      </span>
      <span className="media-caption__links">
        {entry.sources.map((src, idx) => (
          <span key={src.href + src.label} className="media-caption__link-wrap">
            {idx > 0 && (
              <span className="media-caption__comma" aria-hidden="true">
                ,{' '}
              </span>
            )}
            <a
              href={src.href}
              target="_blank"
              rel="noopener noreferrer"
              className="media-caption__link"
            >
              {src.label}
              <span className="media-caption__arrow" aria-hidden="true">
                ↗
              </span>
            </a>
          </span>
        ))}
      </span>
    </p>
  );
}
