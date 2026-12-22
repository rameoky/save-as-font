import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getChapters, LONGREAD_CHAPTERS } from '../data/chapters';
import { useLanguage } from '../i18n/LanguageContext';
import { triggerHaptic } from '../lib/haptics';
import './LongreadNav.css';

interface ChapterTransform {
  x: number;
  y: number;
  rotate: number;
  scale: number;
  opacity: number;
}

/**
 * Mirrored right-edge radial dial geometry:
 *   diff =  0 ->   0deg, x=  0, y=  0, scale=1    (12px ExtraBold #363636)
 *   diff = -1 -> +12deg, x= +3, y=-16, scale=0.75 (9px Medium #838383)
 *   diff = -2 -> +30deg, x= +8, y=-30, scale=0.75 (9px Medium #838383)
 *   diff = +1 -> -12deg, x= +3, y=+16, scale=0.75
 *   diff = +2 -> -30deg, x= +8, y=+30, scale=0.75
 */
function getChapterDialTransform(diff: number): ChapterTransform {
  const abs = Math.abs(diff);
  const sign = Math.sign(diff);

  if (abs === 0) {
    return { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 };
  }
  if (abs === 1) {
    return { x: 3, y: sign * 16, rotate: -sign * 12, scale: 0.75, opacity: 1 };
  }
  if (abs === 2) {
    return { x: 8, y: sign * 30, rotate: -sign * 30, scale: 0.75, opacity: 1 };
  }
  if (abs === 3) {
    return { x: 13, y: sign * 42, rotate: -sign * 44, scale: 0.68, opacity: 0.58 };
  }
  return { x: 18, y: sign * 52, rotate: -sign * 54, scale: 0.62, opacity: 0.36 };
}

function scrollToSectionById(id: string): void {
  const target = document.getElementById(id);
  if (!target) return;
  const top = target.getBoundingClientRect().top + window.scrollY - 104;
  window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

export function LongreadNav() {
  const { lang, t } = useLanguage();
  const chapters = useMemo(() => getChapters(lang), [lang]);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [activeItemByChapter, setActiveItemByChapter] = useState<number[]>(() =>
    LONGREAD_CHAPTERS.map(() => 0),
  );
  const [isActiveTabHovered, setIsActiveTabHovered] = useState(false);
  const [isItemsHovered, setIsItemsHovered] = useState(false);

  const chaptersRef = useRef<HTMLDivElement | null>(null);
  const itemsRef = useRef<HTMLDivElement | null>(null);
  const lastWheelAtRef = useRef(0);
  const wheelAccumRef = useRef(0);

  const activeChapter = chapters[activeChapterIdx];
  const activeItemIdx = activeItemByChapter[activeChapterIdx] ?? 0;

  // Sub-items appear ONLY when hovering the active chapter tab (or the open list itself)
  const isItemsRevealed = isActiveTabHovered || isItemsHovered;

  const selectChapter = useCallback((idx: number, shouldScroll = true) => {
    const clamped = Math.max(0, Math.min(LONGREAD_CHAPTERS.length - 1, idx));
    setActiveChapterIdx((prev) => {
      if (prev !== clamped) {
        triggerHaptic('chapter');
      }
      return clamped;
    });
    if (shouldScroll) {
      scrollToSectionById(LONGREAD_CHAPTERS[clamped].id);
    }
  }, []);

  const selectItem = useCallback(
    (itemIdx: number, shouldScroll = true) => {
      const items = LONGREAD_CHAPTERS[activeChapterIdx].items;
      const clamped = Math.max(0, Math.min(items.length - 1, itemIdx));
      setActiveItemByChapter((prev) => {
        const next = [...prev];
        if (next[activeChapterIdx] !== clamped) {
          triggerHaptic('item');
        }
        next[activeChapterIdx] = clamped;
        return next;
      });
      if (shouldScroll) {
        scrollToSectionById(items[clamped].id);
      }
    },
    [activeChapterIdx],
  );

  /** Scroll-spy via IntersectionObserver: keeps active chapter/case synced as user reads */
  useEffect(() => {
    const chapterEls = LONGREAD_CHAPTERS.map((ch) => document.getElementById(ch.id)).filter(
      (el): el is HTMLElement => el !== null,
    );
    if (chapterEls.length === 0) return;

    const chapterObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const idx = LONGREAD_CHAPTERS.findIndex((c) => c.id === entry.target.id);
          if (idx !== -1) {
            setActiveChapterIdx(idx);
          }
        }
      },
      { rootMargin: '-30% 0px -55% 0px', threshold: 0 },
    );

    chapterEls.forEach((el) => chapterObserver.observe(el));

    const itemEls: { el: HTMLElement; chapterIdx: number; itemIdx: number }[] = [];
    LONGREAD_CHAPTERS.forEach((ch, cIdx) => {
      ch.items.forEach((item, iIdx) => {
        const el = document.getElementById(item.id);
        if (el) itemEls.push({ el, chapterIdx: cIdx, itemIdx: iIdx });
      });
    });

    const itemObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const match = itemEls.find((m) => m.el === entry.target);
          if (match) {
            setActiveChapterIdx(match.chapterIdx);
            setActiveItemByChapter((prev) => {
              if (prev[match.chapterIdx] === match.itemIdx) return prev;
              const next = [...prev];
              next[match.chapterIdx] = match.itemIdx;
              return next;
            });
          }
        }
      },
      { rootMargin: '-35% 0px -45% 0px', threshold: 0 },
    );

    itemEls.forEach((m) => itemObserver.observe(m.el));

    return () => {
      chapterObserver.disconnect();
      itemObserver.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = chaptersRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      // Always block page scroll when wheeling over the chapter dial
      e.preventDefault();
      e.stopPropagation();

      wheelAccumRef.current += e.deltaY;
      if (Math.abs(wheelAccumRef.current) < 22) return;

      const dir = wheelAccumRef.current > 0 ? 1 : -1;
      wheelAccumRef.current = 0;

      const now = performance.now();
      if (now - lastWheelAtRef.current < 160) return;
      lastWheelAtRef.current = now;

      // Flip chapters in the dial WITHOUT scrolling the longread (click jumps to section)
      selectChapter(activeChapterIdx + dir, false);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [activeChapterIdx, selectChapter]);

  useEffect(() => {
    const el = itemsRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      if (!isItemsRevealed) return;
      // Always block page scroll when wheeling over the revealed font list
      e.preventDefault();
      e.stopPropagation();

      wheelAccumRef.current += e.deltaY;
      if (Math.abs(wheelAccumRef.current) < 20) return;

      const dir = wheelAccumRef.current > 0 ? 1 : -1;
      wheelAccumRef.current = 0;

      const now = performance.now();
      if (now - lastWheelAtRef.current < 140) return;
      lastWheelAtRef.current = now;

      // Flip fonts in the list WITHOUT scrolling the longread (click jumps to section)
      selectItem(activeItemIdx + dir, false);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [activeItemIdx, isItemsRevealed, selectItem]);

  return (
    <nav
      className="longread-nav"
      aria-label={t('Навигация по главам лонгрида', 'Longread chapter navigation')}
      onPointerLeave={() => {
        wheelAccumRef.current = 0;
        setIsActiveTabHovered(false);
        setIsItemsHovered(false);
      }}
    >
      <div
        ref={chaptersRef}
        className="longread-nav__chapters"
        role="tablist"
        aria-orientation="vertical"
      >
        {chapters.map((chapter, idx) => {
          const diff = idx - activeChapterIdx;
          const isActive = diff === 0;
          const t = getChapterDialTransform(diff);

          return (
            <button
              key={chapter.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`chapter-panel-${chapter.id}`}
              className={`longread-nav__chapter-btn${isActive ? ' is-active' : ''}`}
              style={{
                transform: `translate3d(${t.x}px, calc(-50% + ${t.y}px), 0) rotate(${t.rotate}deg) scale(${t.scale})`,
                opacity: t.opacity,
              }}
              onPointerEnter={() => setIsActiveTabHovered(isActive)}
              onFocus={() => setIsActiveTabHovered(isActive)}
              onBlur={() => setIsActiveTabHovered(false)}
              onClick={() => {
                selectChapter(idx, true);
                setIsActiveTabHovered(true);
              }}
            >
              {chapter.label}
            </button>
          );
        })}
      </div>

      <div
        ref={itemsRef}
        id={`chapter-panel-${activeChapter.id}`}
        className={`longread-nav__items${isItemsRevealed ? ' is-revealed' : ''}`}
        role="tabpanel"
        aria-label={t(
          `Разделы: ${activeChapter.label}`,
          `Sections: ${activeChapter.label}`,
        )}
        aria-hidden={!isItemsRevealed}
        onPointerEnter={() => {
          if (isItemsRevealed) setIsItemsHovered(true);
        }}
        onPointerLeave={() => setIsItemsHovered(false)}
      >
        {activeChapter.items.map((item, idx) => {
          const diff = idx - activeItemIdx;
          const abs = Math.abs(diff);
          const isActive = diff === 0;
          const isVisible = abs <= 1;

          const y = diff === 0 ? 0 : Math.sign(diff) * (abs === 1 ? 15 : 28);
          const scale = isActive ? 1 : 0.75;
          const opacity = isVisible ? 1 : 0;

          return (
            <button
              key={`${activeChapter.id}-${item.id}`}
              type="button"
              tabIndex={isItemsRevealed && isVisible ? 0 : -1}
              aria-current={isActive ? 'location' : undefined}
              className={`longread-nav__item-btn${isActive ? ' is-active' : ''}${isVisible ? '' : ' is-hidden'}`}
              style={{
                transform: `translate3d(0, calc(-50% + ${y}px), 0) scale(${scale})`,
                opacity,
              }}
              onClick={() => selectItem(idx, true)}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
