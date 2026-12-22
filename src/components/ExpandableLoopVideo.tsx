import { useCallback, useEffect, useRef, useState } from 'react';
import { useNearViewport } from '../hooks/useNearViewport';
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
  const [isInView, setIsInView] = useState(false);
  const [isTabVisible, setIsTabVisible] = useState(() =>
    typeof document !== 'undefined' ? !document.hidden : true,
  );

  const containerRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const shouldPlayRef = useRef(false);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;

  // Defer attaching MP4 src / mounting Vimeo iframe until nearing viewport (and after hero cuts)
  const shouldLoad = useNearViewport(containerRef, {
    rootMargin: '450px 0px 450px 0px',
    waitForHero: 'initial',
    once: true,
  });

  // Track exact in-viewport visibility for play/pause gating
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsInView(true);
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsInView(entry.isIntersecting);
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Pause background loops when tab is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setIsTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const shouldPlay = shouldLoad && isInView && isTabVisible;
  shouldPlayRef.current = shouldPlay;

  const sendVimeoCommand = useCallback((method: string, value?: number | boolean) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const msg = value === undefined ? { method } : { method, value };
    win.postMessage(JSON.stringify(msg), 'https://player.vimeo.com');
  }, []);

  // Sync mute & viewport playback for local MP4
  useEffect(() => {
    if (!src) return;
    const video = videoRef.current;
    if (!video) return;
    video.muted = isMuted;

    if (shouldPlay) {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Autoplay may wait until decoded frame or user gesture
        });
      }
    } else {
      video.pause();
    }
  }, [src, shouldLoad, shouldPlay, isMuted]);

  // Sync mute & viewport playback for Vimeo embed via Player postMessage API
  useEffect(() => {
    if (!vimeoId || !shouldLoad) return;
    sendVimeoCommand('setMuted', isMuted);
    sendVimeoCommand('setVolume', isMuted ? 0 : 1);
    sendVimeoCommand(shouldPlay ? 'play' : 'pause');
  }, [vimeoId, shouldLoad, shouldPlay, isMuted, sendVimeoCommand]);

  // Respond to Vimeo Player `ready` postMessage so initial pause/play applies reliably
  useEffect(() => {
    if (!vimeoId || !shouldLoad) return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== 'https://player.vimeo.com') return;
      const win = iframeRef.current?.contentWindow;
      if (!win || e.source !== win) return;
      try {
        const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        if (data?.event === 'ready') {
          sendVimeoCommand('setMuted', isMutedRef.current);
          sendVimeoCommand('setVolume', isMutedRef.current ? 0 : 1);
          sendVimeoCommand(shouldPlayRef.current ? 'play' : 'pause');
        }
      } catch {
        // Ignore non-JSON messages
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [vimeoId, shouldLoad, sendVimeoCommand]);

  const ensurePlaying = () => {
    if (!shouldPlayRef.current) return;
    const video = videoRef.current;
    if (!video || !video.paused) return;
    video.muted = isMutedRef.current;
    video.play().catch(() => {});
  };

  const handleIframeLoad = () => {
    sendVimeoCommand('setMuted', isMutedRef.current);
    sendVimeoCommand('setVolume', isMutedRef.current ? 0 : 1);
    sendVimeoCommand(shouldPlayRef.current ? 'play' : 'pause');
  };

  const vimeoUrl =
    vimeoId && shouldLoad
      ? `https://player.vimeo.com/video/${vimeoId}?background=1&autoplay=0&loop=1&muted=1&autopause=0&controls=0&title=0&byline=0&portrait=0&badge=0&dnt=1&app_id=122963`
      : undefined;

  return (
    <figure ref={containerRef} className="editorial-case__spread">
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
                src={shouldLoad ? src : undefined}
                loop
                muted={isMuted}
                playsInline
                preload={shouldLoad ? 'auto' : 'none'}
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
