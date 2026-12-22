import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  INITIAL_FIGMA_CUTS,
  INITIAL_HERO_FONT_FAMILIES,
  REMAINING_HERO_FONT_FAMILIES,
  TITLE_LETTER_COUNT,
  TITLE_TEXT,
  TITLE_TOKENS,
  computeVariationSettings,
  pickRandomCut,
  type FontCutSpec,
} from '../data/titleFonts';
import {
  isHeroAllReady,
  markHeroAllReady,
  markHeroInitialReady,
  markTitleFontLoaded,
} from '../lib/loadPriority';
import './HeroTitle.css';

/** Pointer travel distance (px) between calm single-letter font swaps */
const SWAP_DISTANCE_PX = 160;

/**
 * Constant viewport-to-font-size ratio locked exclusively to stage width:
 * At 1140px stage width (1200px viewport), 1140 * 0.152 = 173.3px.
 * NEVER changes on mouse move or font swaps — only when the window resizes.
 */
const STAGE_FONT_RATIO = 0.152;

/** Slot indices immediately followed by a word space ("Save" [3], "as" [5]) */
const WORD_BREAK_AFTER_SLOTS = new Set([3, 5]);

/**
 * Clean publication-grade display names for every font (no technical TRIAL/VAR/VF/GX tags
 * or technical filename hyphens).
 */
function getCutBadgeParts(cut: FontCutSpec): { primary: string; secondary?: string } {
  if (cut.familyGroup === 'History xsTRIAL') {
    const layers = cut.label.replace(/^History\s+/i, '').replace(/\+/g, ' + ');
    return { primary: 'History', secondary: layers };
  }
  if (cut.familyGroup === 'LTR Beowolf') {
    const style = cut.label.replace(/^LTR Beowolf\s+/i, '');
    return { primary: 'Beowolf', secondary: style };
  }
  if (cut.familyGroup === 'Occlusion Grotesque') {
    const year = cut.label.replace(/^Occlusion\s+/i, '');
    return { primary: 'Occlusion Grotesque', secondary: year };
  }
  if (cut.familyGroup === 'Exposure Trial') {
    return { primary: 'Exposure' };
  }
  if (cut.familyGroup === 'Exposure Italic Trial') {
    return { primary: 'Exposure', secondary: 'Italic' };
  }
  if (cut.familyGroup === 'PingPong') {
    return { primary: 'Ping Pong' };
  }
  if (cut.familyGroup === 'kaik Berlin') {
    return { primary: 'Berlin' };
  }
  if (cut.familyGroup.startsWith('Segmentor ')) {
    const num = cut.familyGroup.replace(/^Segmentor\s+/, '');
    return { primary: `PlainText Segmentor ${num}` };
  }
  return { primary: cut.familyGroup };
}

export function HeroTitle() {
  const [cuts, setCuts] = useState<FontCutSpec[]>(() => [...INITIAL_FIGMA_CUTS]);
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const [fontsLoadedTick, setFontsLoadedTick] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const lineRef = useRef<HTMLSpanElement | null>(null);
  const slotRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const glyphRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const badgeRef = useRef<HTMLDivElement | null>(null);
  const lastBadgePartsRef = useRef<{ primary: string; secondary?: string }>({ primary: '' });
  const cutsRef = useRef<FontCutSpec[]>(cuts);
  const lastStageWidthRef = useRef<number>(0);
  const hasInitialLayoutRef = useRef(false);

  // Pointer & 60fps variable-axis refs (zero React re-renders while gliding axes)
  const pointerTargetRef = useRef({ nx: 0.5, ny: 0.5, active: false });
  const pointerSmoothRef = useRef({ nx: 0.5, ny: 0.5 });
  const lastPointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const travelAccRef = useRef(0);
  const lastAppliedFvsRef = useRef<string[]>(Array(TITLE_LETTER_COUNT).fill(''));

  useEffect(() => {
    cutsRef.current = cuts;
    lastAppliedFvsRef.current.fill('');
  }, [cuts]);

  /**
   * Computes exact optical horizontal X positions for all 10 letters so the title
   * always spans 100% of stage width (flush left on S, flush right on t) with
   * natural word spacing. When `animate` is true, letters glide smoothly via CSS
   * translate3d transitions; baseline Y and base font-size never jump.
   */
  const layoutHorizontalPositions = useCallback((animate: boolean) => {
    const stage = stageRef.current;
    const line = lineRef.current;
    if (!stage || !line) return;

    const available = stage.clientWidth;
    if (available <= 0) return;

    const lockedSize = Math.max(24, available * STAGE_FONT_RATIO);
    stage.style.setProperty('--title-base-size', `${lockedSize}px`);

    line.dataset.animateX = animate ? 'true' : 'false';

    // Measure unscaled optical advance width of every glyph
    const widths: number[] = [];
    let totalGlyphWidth = 0;

    for (let i = 0; i < TITLE_LETTER_COUNT; i += 1) {
      const glyph = glyphRefs.current[i];
      const w = glyph ? glyph.offsetWidth : lockedSize * 0.5;
      widths.push(w);
      totalGlyphWidth += w;
    }

    const remaining = available - totalGlyphWidth;
    const wordGapWeight = 3.6;
    const letterGapWeight = 0.35;
    const totalWeight = 2 * wordGapWeight + 7 * letterGapWeight;

    let wordGap: number;
    let letterGap: number;

    if (remaining >= lockedSize * 0.18) {
      const unit = remaining / totalWeight;
      wordGap = unit * wordGapWeight;
      letterGap = unit * letterGapWeight;
    } else {
      // Rare extra-wide combination: tighten gaps cleanly so outer edges stay pinned at 0..available
      wordGap = Math.max(remaining * 0.38, lockedSize * 0.09);
      letterGap = (remaining - 2 * wordGap) / 7;
    }

    let cursorX = 0;
    for (let i = 0; i < TITLE_LETTER_COUNT; i += 1) {
      const slotEl = slotRefs.current[i];
      if (slotEl) {
        if (i === TITLE_LETTER_COUNT - 1) {
          // Last slot is anchored flush-right via CSS right: 0 so it never pokes past viewport
          slotEl.style.transform = 'translate3d(0, 0, 0)';
        } else {
          const maxLeft = Math.max(0, available - widths[i]);
          const x = Math.min(maxLeft, Math.round(cursorX * 10) / 10);
          slotEl.style.transform = `translate3d(${x}px, 0, 0)`;
        }
      }

      if (i < TITLE_LETTER_COUNT - 1) {
        cursorX += widths[i] + (WORD_BREAK_AFTER_SLOTS.has(i) ? wordGap : letterGap);
      }
    }
  }, []);

  /** Reflow horizontal targets smoothly whenever cuts or loaded fonts update */
  useLayoutEffect(() => {
    const shouldAnimate = hasInitialLayoutRef.current;
    layoutHorizontalPositions(shouldAnimate);
    if (!hasInitialLayoutRef.current) {
      hasInitialLayoutRef.current = true;
    }
  }, [cuts, fontsLoadedTick, layoutHorizontalPositions]);

  /** On viewport resize, snap immediately without transition lag */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    lastStageWidthRef.current = Math.round(stage.clientWidth);
    let roRaf = 0;

    const ro = new ResizeObserver(() => {
      const nextWidth = Math.round(stage.clientWidth);
      if (nextWidth === lastStageWidthRef.current) return;
      lastStageWidthRef.current = nextWidth;
      window.cancelAnimationFrame(roRaf);
      roRaf = window.requestAnimationFrame(() => {
        layoutHorizontalPositions(false);
      });
    });
    ro.observe(stage);
    return () => {
      window.cancelAnimationFrame(roRaf);
      ro.disconnect();
    };
  }, [layoutHorizontalPositions]);

  /**
   * Priority 0: load UI fonts + the 10 initial HeroTitle cuts IMMEDIATELY (no wait on
   * document.fonts.ready) and signal `markHeroInitialReady()` so below-the-fold sections
   * stay quiet until the title is crisp.
   * Priority 1: warm the remaining swap fonts smallest-first in batches of 6, then signal
   * `markHeroAllReady()`.
   */
  useEffect(() => {
    if (!('fonts' in document)) {
      markHeroInitialReady();
      markHeroAllReady();
      return;
    }
    let cancelled = false;

    const loadPrioritized = async () => {
      // Stage 0: UI fonts + the 10 initial cuts in parallel
      const stage0: Promise<unknown>[] = [
        document.fonts.load('700 18px "Helvetica Rounded"', 'Save as Font'),
        document.fonts.load('400 18px "Nunito Variable"', 'Save as Font'),
        ...INITIAL_HERO_FONT_FAMILIES.map((family) =>
          document.fonts
            .load(`100px "${family}"`, 'Save as font')
            .then(() => {
              markTitleFontLoaded(family);
            }),
        ),
      ];

      await Promise.allSettled(stage0);
      if (cancelled) return;
      markHeroInitialReady();
      setFontsLoadedTick((t) => t + 1);

      // Stage 1: remaining hero swap fonts sorted smallest-first
      const batchSize = 6;
      for (let i = 0; i < REMAINING_HERO_FONT_FAMILIES.length; i += batchSize) {
        if (cancelled) return;
        const batch = REMAINING_HERO_FONT_FAMILIES.slice(i, i + batchSize);
        await Promise.allSettled(
          batch.map((family) =>
            document.fonts
              .load(`100px "${family}"`, 'Save as font')
              .then(() => {
                markTitleFontLoaded(family);
              }),
          ),
        );
      }

      if (cancelled) return;
      markHeroAllReady();
      setFontsLoadedTick((t) => t + 1);
    };

    void loadPrioritized();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Mutates a single chosen slot; neighbors glide smoothly horizontally */
  const mutateSlot = useCallback((idx: number) => {
    setCuts((prev) => {
      if (idx < 0 || idx >= prev.length) return prev;
      const next = [...prev];

      const neighborGroups: string[] = [];
      if (idx > 0) neighborGroups.push(next[idx - 1].familyGroup);
      if (idx < next.length - 1) neighborGroups.push(next[idx + 1].familyGroup);

      next[idx] = pickRandomCut({
        avoidIds: [next[idx].id],
        avoidGroups: neighborGroups,
        onlyLoaded: !isHeroAllReady(),
      });
      return next;
    });
  }, []);

  /** Full shuffle of all 10 letters (triggered on click / tap) */
  const shuffleAll = useCallback(() => {
    setCuts((prev) => {
      const next: FontCutSpec[] = [];
      const onlyLoaded = !isHeroAllReady();
      for (let i = 0; i < TITLE_LETTER_COUNT; i += 1) {
        const avoidGroups = i > 0 ? [next[i - 1].familyGroup] : [];
        next.push(
          pickRandomCut({
            avoidIds: [prev[i].id],
            avoidGroups,
            onlyLoaded,
          }),
        );
      }
      return next;
    });
  }, []);

  /** On-demand 60fps variable-axis driver (idles at 0fps when cursor stops or hero is off-screen) */
  useEffect(() => {
    let rafId = 0;
    let inViewport = true;

    const stageEl = stageRef.current;
    const io =
      stageEl && typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (items) => {
              inViewport = items.some((it) => it.isIntersecting);
              if (!inViewport && rafId) {
                window.cancelAnimationFrame(rafId);
                rafId = 0;
              }
            },
            { rootMargin: '80px' },
          )
        : null;
    if (io && stageEl) {
      io.observe(stageEl);
    }

    const tick = () => {
      rafId = 0;
      if (!inViewport) return;
      const target = pointerTargetRef.current;
      const smooth = pointerSmoothRef.current;

      if (!target.active) return;

      const dx = target.nx - smooth.nx;
      const dy = target.ny - smooth.ny;
      smooth.nx += dx * 0.22;
      smooth.ny += dy * 0.22;

      const currentCuts = cutsRef.current;
      for (let i = 0; i < currentCuts.length; i += 1) {
        const cut = currentCuts[i];
        const el = glyphRefs.current[i];
        if (!el) continue;

        if (cut.axes && cut.axes.length > 0) {
          const fvs = computeVariationSettings(cut, smooth.nx, smooth.ny, i, false) ?? '';
          if (fvs !== lastAppliedFvsRef.current[i]) {
            el.style.fontVariationSettings = fvs;
            const wghtAxis = cut.axes.find((a) => a.tag === 'wght');
            if (wghtAxis) {
              const t = wghtAxis.driver === 'x' ? smooth.nx : smooth.ny;
              const wVal = Math.round(wghtAxis.min + (wghtAxis.max - wghtAxis.min) * t);
              el.style.fontWeight = String(wVal);
            }
            lastAppliedFvsRef.current[i] = fvs;
          }
        } else if (lastAppliedFvsRef.current[i] !== '') {
          el.style.fontVariationSettings = '';
          el.style.fontWeight = '';
          lastAppliedFvsRef.current[i] = '';
        }
      }

      // Stop looping once settled so scrolling runs with zero main-thread overhead
      if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const positionCursorBadge = (clientX: number, clientY: number) => {
      const badgeEl = badgeRef.current;
      if (!badgeEl) return;
      const bw = badgeEl.offsetWidth || 160;
      const bh = badgeEl.offsetHeight || 28;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const offsetX = 14;
      const offsetY = 18;

      let bx = clientX + offsetX;
      if (bx + bw + 12 > vw) {
        bx = Math.max(12, clientX - bw - offsetX);
      }
      let by = clientY + offsetY;
      if (by + bh + 12 > vh) {
        by = Math.max(12, clientY - bh - 12);
      }

      badgeEl.style.transform = `translate3d(${Math.round(bx)}px, ${Math.round(by)}px, 0)`;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!inViewport) return;
      const vw = Math.max(window.innerWidth, 1);
      const vh = Math.max(window.innerHeight, 1);
      const nx = Math.min(1, Math.max(0, e.clientX / vw));
      const ny = Math.min(1, Math.max(0, e.clientY / vh));

      positionCursorBadge(e.clientX, e.clientY);
      pointerTargetRef.current = { nx, ny, active: true };
      scheduleTick();

      const last = lastPointerPosRef.current;
      lastPointerPosRef.current = { x: e.clientX, y: e.clientY };

      if (!last) return;

      const dist = Math.hypot(e.clientX - last.x, e.clientY - last.y);
      travelAccRef.current += dist;

      if (travelAccRef.current >= SWAP_DISTANCE_PX) {
        travelAccRef.current %= SWAP_DISTANCE_PX;

        const focusSlot = Math.min(
          TITLE_LETTER_COUNT - 1,
          Math.max(0, Math.floor(nx * TITLE_LETTER_COUNT)),
        );
        const chosenSlot =
          Math.random() < 0.6
            ? focusSlot
            : Math.floor(Math.random() * TITLE_LETTER_COUNT);

        mutateSlot(chosenSlot);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    return () => {
      io?.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [mutateSlot]);

  const activeBadge =
    hoveredSlot !== null ? getCutBadgeParts(cuts[hoveredSlot]) : lastBadgePartsRef.current;
  if (hoveredSlot !== null) {
    lastBadgePartsRef.current = activeBadge;
  }

  return (
    <section className="hero-title" aria-label={TITLE_TEXT}>
      <div
        ref={stageRef}
        className="hero-title__stage"
        onClick={shuffleAll}
        onPointerLeave={() => setHoveredSlot(null)}
      >
        <h1 className="hero-title__heading" aria-label={TITLE_TEXT}>
          <span
            ref={lineRef}
            className="hero-title__line"
            data-animate-x="false"
            aria-hidden="true"
          >
            {TITLE_TOKENS.filter((t) => t.type === 'letter').map((token) => {
              const slotIndex = token.slotIndex!;
              const cut = cuts[slotIndex];
              const displayChar = cut.charOverrides?.[token.char] ?? token.char;
              const charScale = cut.perCharScale?.[token.char] ?? 1;
              const combinedScale = cut.scale * charScale;
              const yOffset =
                (cut.yOffsetEm ?? 0) + (cut.perCharYOffsetEm?.[token.char] ?? 0);

              const useDefaultAxes = !pointerTargetRef.current.active;
              const initialFvs = computeVariationSettings(
                cut,
                pointerSmoothRef.current.nx,
                pointerSmoothRef.current.ny,
                slotIndex,
                useDefaultAxes,
              );

              const wghtAxis = cut.axes?.find((a) => a.tag === 'wght');
              const initialWeight = wghtAxis
                ? useDefaultAxes
                  ? wghtAxis.defaultValue
                  : Math.round(
                      wghtAxis.min +
                        (wghtAxis.max - wghtAxis.min) *
                          (wghtAxis.driver === 'x'
                            ? pointerSmoothRef.current.nx
                            : pointerSmoothRef.current.ny),
                    )
                : 400;

              const glyphStyle: CSSProperties = {
                fontSize: `${combinedScale}em`,
                fontStyle: cut.fontStyle ?? 'normal',
                fontWeight: initialWeight,
                fontVariationSettings: initialFvs,
                transform: yOffset !== 0 ? `translateY(${yOffset}em)` : undefined,
              };

              const isLayered = cut.cssFamilies.length > 1;
              const isHovered = hoveredSlot === slotIndex;

              const slotClass = [
                'hero-title__slot',
                slotIndex === 0 ? 'hero-title__slot--first' : '',
                slotIndex === TITLE_LETTER_COUNT - 1 ? 'hero-title__slot--last' : '',
                isHovered ? 'is-hovered' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <span
                  key={`slot-${slotIndex}`}
                  ref={(node) => {
                    slotRefs.current[slotIndex] = node;
                  }}
                  className={slotClass}
                  onPointerEnter={() => setHoveredSlot(slotIndex)}
                  onPointerLeave={() =>
                    setHoveredSlot((prev) => (prev === slotIndex ? null : prev))
                  }
                >
                  <span className="hero-title__cell-strut" />
                  <span
                    ref={(node) => {
                      glyphRefs.current[slotIndex] = node;
                    }}
                    className="hero-title__glyph"
                    data-slot={slotIndex}
                    data-font-id={cut.id}
                    data-font-group={cut.familyGroup}
                    style={
                      isLayered
                        ? glyphStyle
                        : { ...glyphStyle, fontFamily: `"${cut.cssFamilies[0]}"` }
                    }
                  >
                    {isLayered ? (
                      <span className="hero-title__layers">
                        {cut.cssFamilies.map((family) => (
                          <span
                            key={family}
                            className="hero-title__layer"
                            style={{ fontFamily: `"${family}"` }}
                          >
                            {displayChar}
                          </span>
                        ))}
                      </span>
                    ) : (
                      displayChar
                    )}
                  </span>
                </span>
              );
            })}
          </span>
        </h1>
      </div>

      <div
        ref={badgeRef}
        className={`hero-title__cursor-badge${hoveredSlot !== null ? ' is-visible' : ''}`}
        aria-hidden="true"
      >
        <span className="hero-title__badge-family">{activeBadge.primary}</span>
        {activeBadge.secondary && (
          <span className="hero-title__badge-cut">{activeBadge.secondary}</span>
        )}
      </div>
    </section>
  );
}
