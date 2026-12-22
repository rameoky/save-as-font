import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { useNearViewport } from '../hooks/useNearViewport';
import { useLanguage } from '../i18n/LanguageContext';
import './SpreadGallery.css';

export interface SpreadGalleryItem {
  id: string;
  src: string;
  alt: string;
  fit?: 'cover' | 'contain';
  bgColor?: string;
}

interface SpreadGalleryProps {
  items: SpreadGalleryItem[];
  aspectRatio?: number;
}

interface GalleryMetrics {
  fullW: number;
  colLeft: number;
  colW: number;
  thumbW: number;
  gap: number;
  expandedLeft: number;
  expandedW: number;
  expandedH: number;
  thumbsRestLeft: number;
  colScale: number;
}

const ANIM_DURATION_MS = 620;
const RAIL_GAP = 24;

function easeOutQuart(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv * inv;
}

export function SpreadGallery({ items, aspectRatio = 1.34 }: SpreadGalleryProps) {
  const { t } = useLanguage();
  const [activeIndex, setActiveIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState<number | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  const selectSpread = useCallback((nextIdx: number) => {
    setActiveIndex((cur) => {
      if (cur === nextIdx) return cur;
      setPrevIndex(cur);
      return nextIdx;
    });
  }, []);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const probeColRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const mainFrameRef = useRef<HTMLDivElement | null>(null);
  const thumbsRef = useRef<HTMLDivElement | null>(null);

  const isNear = useNearViewport(rootRef, {
    rootMargin: '700px 0px 700px 0px',
    waitForHero: 'initial',
    once: true,
  });

  const metricsRef = useRef<GalleryMetrics>({
    fullW: 1041,
    colLeft: 441.7,
    colW: 599.3,
    thumbW: 144,
    gap: RAIL_GAP,
    expandedLeft: 168,
    expandedW: 873,
    expandedH: 873 / aspectRatio,
    thumbsRestLeft: 273.7,
    colScale: 599.3 / 873,
  });

  const progressRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const applyVisual = useCallback((p: number) => {
    const stage = stageRef.current;
    const mainFrame = mainFrameRef.current;
    const thumbs = thumbsRef.current;
    if (!stage || !mainFrame || !thumbs) return;

    const m = metricsRef.current;
    const curScale = m.colScale + (1 - m.colScale) * p;
    const curMainLeft = m.colLeft + (m.expandedLeft - m.colLeft) * p;
    const curThumbsLeft = m.thumbsRestLeft * (1 - p);
    const curHeight = m.expandedH * curScale;

    stage.style.height = `${curHeight.toFixed(2)}px`;
    mainFrame.style.width = `${m.expandedW.toFixed(2)}px`;
    mainFrame.style.height = `${m.expandedH.toFixed(2)}px`;
    mainFrame.style.transform = `translate3d(${curMainLeft.toFixed(2)}px, 0, 0) scale(${curScale.toFixed(5)})`;

    thumbs.style.width = `${m.thumbW.toFixed(2)}px`;
    thumbs.style.transform = `translate3d(${curThumbsLeft.toFixed(2)}px, 0, 0)`;
  }, []);

  const measure = useCallback(() => {
    const root = rootRef.current;
    const probe = probeColRef.current;
    if (!root || !probe) return;

    const rootRect = root.getBoundingClientRect();
    const probeRect = probe.getBoundingClientRect();
    if (rootRect.width <= 0) return;

    const fullW = rootRect.width;
    const colW = probeRect.width > 0 ? probeRect.width : fullW;
    const colLeft = Math.max(0, probeRect.left - rootRect.left);

    // Compute thumbnail column width proportional to aspect ratio
    // Switch to a compact 2-column rail when there are more than 4 items
    const isTwoCol = items.length > 4;
    const colH = colW / aspectRatio;
    let thumbW: number;
    if (isTwoCol) {
      const rows = Math.ceil(items.length / 2);
      const thumbGap = 8;
      const maxThumbH = (colH - thumbGap * (rows - 1)) / rows;
      const singleThumbW = Math.max(64, Math.min(96, maxThumbH * aspectRatio));
      thumbW = Math.min(singleThumbW * 2 + thumbGap, Math.max(120, colLeft - RAIL_GAP));
    } else {
      const thumbGap = 12;
      const maxThumbH = (colH - thumbGap * (items.length - 1)) / items.length;
      const thumbWByHeight = maxThumbH * aspectRatio;
      thumbW = Math.max(96, Math.min(156, thumbWByHeight, colLeft - RAIL_GAP));
    }

    const gap = RAIL_GAP;
    const expandedLeft = thumbW + gap;
    const expandedW = Math.max(colW, fullW - expandedLeft);
    const expandedH = expandedW / aspectRatio;
    const thumbsRestLeft = Math.max(0, colLeft - gap - thumbW);
    const colScale = Math.min(1, colW / expandedW);

    metricsRef.current = {
      fullW,
      colLeft,
      colW,
      thumbW,
      gap,
      expandedLeft,
      expandedW,
      expandedH,
      thumbsRestLeft,
      colScale,
    };

    applyVisual(progressRef.current);
  }, [aspectRatio, items.length, applyVisual]);

  useLayoutEffect(() => {
    measure();
    const root = rootRef.current;
    if (!root || typeof ResizeObserver === 'undefined') return;

    let lastWidth = root.clientWidth;
    let resizeRaf: number | null = null;
    const ro = new ResizeObserver(() => {
      if (root.clientWidth === lastWidth) return;
      lastWidth = root.clientWidth;
      if (resizeRaf !== null) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = null;
        measure();
      });
    });
    ro.observe(root);

    return () => {
      ro.disconnect();
      if (resizeRaf !== null) cancelAnimationFrame(resizeRaf);
    };
  }, [measure]);

  const animateTo = useCallback(
    (target: number) => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) {
        progressRef.current = target;
        applyVisual(target);
        return;
      }

      const startP = progressRef.current;
      const delta = target - startP;
      if (Math.abs(delta) < 0.0005) {
        progressRef.current = target;
        applyVisual(target);
        return;
      }

      const duration = Math.max(180, ANIM_DURATION_MS * Math.abs(delta));
      let startTime: number | null = null;

      const step = (now: number) => {
        if (startTime === null) startTime = now;
        const t = Math.min(1, (now - startTime) / duration);
        const p = startP + delta * easeOutQuart(t);
        progressRef.current = p;
        applyVisual(p);

        if (t < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          progressRef.current = target;
          applyVisual(target);
          rafRef.current = null;
        }
      };

      rafRef.current = requestAnimationFrame(step);
    },
    [applyVisual],
  );

  useEffect(() => {
    animateTo(isExpanded ? 1 : 0);
  }, [isExpanded, animateTo]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExpanded]);

  const activeItem = items[activeIndex] ?? items[0];

  return (
    <div
      ref={rootRef}
      className="spread-gallery"
      style={{ '--spread-aspect': String(aspectRatio) } as CSSProperties}
    >
      <div className="spread-gallery__probe-grid" aria-hidden="true">
        <div ref={probeColRef} className="spread-gallery__probe-col" />
      </div>

      <div ref={stageRef} className="spread-gallery__stage">
        <div
          ref={thumbsRef}
          className={`spread-gallery__thumbs${items.length > 4 ? ' is-two-col' : ''}`}
          style={
            {
              '--spread-count': items.length,
              '--spread-mobile-cols': Math.min(items.length, 4),
            } as CSSProperties
          }
          role="tablist"
          aria-label={t('Выбор разворота', 'Select spread')}
        >
          {items.map((item, idx) => {
            const selected = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-label={t(
                  `Разворот ${idx + 1}: ${item.alt}`,
                  `Spread ${idx + 1}: ${item.alt}`,
                )}
                className={`spread-gallery__thumb${selected ? ' is-active' : ''}`}
                onClick={() => selectSpread(idx)}
              >
                {isNear && (
                  <img
                    src={item.src}
                    alt=""
                    className="spread-gallery__thumb-img"
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div ref={mainFrameRef} className="spread-gallery__main-frame">
          <button
            type="button"
            className={`spread-gallery__main-btn${isExpanded ? ' is-expanded' : ''}`}
            style={activeItem.bgColor ? { backgroundColor: activeItem.bgColor } : undefined}
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            aria-label={
              isExpanded
                ? t(`Свернуть: ${activeItem.alt}`, `Collapse: ${activeItem.alt}`)
                : t(`Увеличить: ${activeItem.alt}`, `Expand: ${activeItem.alt}`)
            }
          >
            {isNear &&
              items.map((item, idx) => {
                const isActive = idx === activeIndex;
                const isPrev = idx === prevIndex && !isActive;
                return (
                  <img
                    key={isActive ? `${item.id}-active-${activeIndex}` : item.id}
                    src={item.src}
                    alt={isActive ? item.alt : ''}
                    aria-hidden={!isActive}
                    style={
                      item.fit === 'contain' || item.bgColor
                        ? {
                            objectFit: item.fit ?? 'cover',
                            backgroundColor: item.bgColor,
                          }
                        : undefined
                    }
                    className={`spread-gallery__main-img${
                      isActive
                        ? prevIndex !== null
                          ? ' is-entering'
                          : ' is-visible'
                        : isPrev
                          ? ' is-base'
                          : ''
                    }`}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                  />
                );
              })}
          </button>
        </div>
      </div>
    </div>
  );
}
