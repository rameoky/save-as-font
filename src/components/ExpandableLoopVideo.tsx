import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { ExpandableMedia } from './ExpandableMedia';
import './ExpandableLoopVideo.css';

interface ExpandableLoopVideoProps {
  /** Local MP4 source (e.g. Segmentor videos) */
  src?: string;
  /** Vimeo video ID (e.g. kinesics.regular videos) */
  vimeoId?: string;
  aspectRatio: number;
  label: string;
}

export function ExpandableLoopVideo({
  src,
  vimeoId,
  aspectRatio,
  label,
}: ExpandableLoopVideoProps) {
  const { t } = useLanguage();
  const [isMuted, setIsMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const sendVimeoCommand = useCallback(
    (method: string, value?: number | boolean) => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      const msg = value === undefined ? { method } : { method, value };
      win.postMessage(JSON.stringify(msg), 'https://player.vimeo.com');
    },
    [],
  );

  // Sync mute state for local MP4
  useEffect(() => {
    if (!src) return;
    const video = videoRef.current;
    if (!video) return;
    video.muted = isMuted;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Autoplay may wait until decoded frame or user gesture
      });
    }
  }, [src, isMuted]);

  // Sync mute state for Vimeo embed via Player postMessage API
  useEffect(() => {
    if (!vimeoId) return;
    sendVimeoCommand('setMuted', isMuted);
    sendVimeoCommand('setVolume', isMuted ? 0 : 1);
    sendVimeoCommand('play');
  }, [vimeoId, isMuted, sendVimeoCommand]);

  const ensurePlaying = () => {
    const video = videoRef.current;
    if (!video || !video.paused) return;
    video.muted = isMuted;
    video.play().catch(() => {});
  };

  const handleIframeLoad = () => {
    sendVimeoCommand('setMuted', isMuted);
    sendVimeoCommand('setVolume', isMuted ? 0 : 1);
    sendVimeoCommand('play');
  };

  const vimeoUrl = vimeoId
    ? `https://player.vimeo.com/video/${vimeoId}?background=1&autoplay=1&loop=1&muted=1&autopause=0&controls=0&title=0&byline=0&portrait=0&badge=0&dnt=1&app_id=122963`
    : undefined;

  return (
    <figure className="editorial-case__spread">
      <ExpandableMedia
        aspectRatio={aspectRatio}
        overlay={() => (
          <button
            type="button"
            className="expandable-video__sound-btn"
            onClick={(e) => {
              e.stopPropagation();
              setIsMuted((prev) => !prev);
            }}
            aria-label={
              isMuted ? t('Включить звук', 'Unmute audio') : t('Выключить звук', 'Mute audio')
            }
            aria-pressed={!isMuted}
            title={isMuted ? t('Включить звук', 'Unmute') : t('Выключить звук', 'Mute')}
          >
            {isMuted ? (
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M3 6.2H5.4L8.6 3.5V12.5L5.4 9.8H3V6.2Z"
                  stroke="currentColor"
                  strokeWidth="1.45"
                  strokeLinejoin="round"
                />
                <path
                  d="M11.2 6L14 10M14 6L11.2 10"
                  stroke="currentColor"
                  strokeWidth="1.45"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M3 6.2H5.4L8.6 3.5V12.5L5.4 9.8H3V6.2Z"
                  stroke="currentColor"
                  strokeWidth="1.45"
                  strokeLinejoin="round"
                />
                <path
                  d="M11 5.6C11.8 6.35 12.2 7.15 12.2 8C12.2 8.85 11.8 9.65 11 10.4"
                  stroke="currentColor"
                  strokeWidth="1.45"
                  strokeLinecap="round"
                />
                <path
                  d="M12.7 3.9C13.95 5.1 14.55 6.45 14.55 8C14.55 9.55 13.95 10.9 12.7 12.1"
                  stroke="currentColor"
                  strokeWidth="1.45"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </button>
        )}
      >
        {({ isExpanded, toggle }) => (
          <div
            role="button"
            tabIndex={0}
            className={`expandable-video__btn${isExpanded ? ' is-expanded' : ''}`}
            onClick={toggle}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggle();
              }
            }}
            aria-expanded={isExpanded}
            aria-label={
              isExpanded
                ? t(`Свернуть: ${label}`, `Collapse: ${label}`)
                : t(`Увеличить: ${label}`, `Expand: ${label}`)
            }
          >
            {src ? (
              <video
                ref={videoRef}
                src={src}
                autoPlay
                loop
                muted={isMuted}
                playsInline
                preload="auto"
                disablePictureInPicture
                disableRemotePlayback
                onCanPlay={ensurePlaying}
                onEnded={ensurePlaying}
                aria-label={label}
                className="expandable-video__media"
              />
            ) : vimeoUrl ? (
              <iframe
                ref={iframeRef}
                src={vimeoUrl}
                title={label}
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={handleIframeLoad}
                tabIndex={-1}
                className="expandable-video__iframe"
              />
            ) : null}
          </div>
        )}
      </ExpandableMedia>
    </figure>
  );
}
