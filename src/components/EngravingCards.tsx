import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import './EngravingCards.css';

export interface EngravingCardItem {
  id: string;
  src: string;
  title: string;
  alt: string;
}

interface EngravingCardsProps {
  items: EngravingCardItem[];
  /** Optional external active card index (e.g. from hovering linked editorial text) */
  externalActiveIndex?: number | null;
}

interface CardMotionState {
  scale: number;
  rotateY: number;
  rotateX: number;
  shiftX: number;
  shadeRight: number;
  shadeLeft: number;
}

const REST_STATE: CardMotionState = {
  scale: 1,
  rotateY: 0,
  rotateX: 0,
  shiftX: 0,
  shadeRight: 0,
  shadeLeft: 0,
};

const LERP_FACTOR = 0.15;
const SETTLE_EPS = 0.0012;
const MAX_ROTATE_Y = 20;

export function EngravingCards({
  items,
  externalActiveIndex = null,
}: EngravingCardsProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const badgeRef = useRef<HTMLDivElement | null>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const shadeRightRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const shadeLeftRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const lastTitleRef = useRef<string>(items[0]?.title ?? '');

  // Continuous pointer position inside the card row (null when pointer is outside)
  const pointerPosRef = useRef<{ x: number; y: number } | null>(null);

  const activeIndex = hoveredIndex !== null ? hoveredIndex : externalActiveIndex;
  const isBadgeVisible = hoveredIndex !== null;

  const currentStatesRef = useRef<CardMotionState[]>(items.map(() => ({ ...REST_STATE })));
  const targetStatesRef = useRef<CardMotionState[]>(items.map(() => ({ ...REST_STATE })));
  const rafIdRef = useRef<number | null>(null);

  const applyCardDom = useCallback((idx: number, s: CardMotionState) => {
    const cardEl = cardRefs.current[idx];
    if (cardEl) {
      const isFlat =
        Math.abs(s.scale - 1) < 0.0008 &&
        Math.abs(s.rotateY) < 0.04 &&
        Math.abs(s.rotateX) < 0.04 &&
        Math.abs(s.shiftX) < 0.04;
      cardEl.style.transform = isFlat
        ? ''
        : `perspective(1000px) translate3d(${s.shiftX.toFixed(2)}px, 0, 0) rotateX(${s.rotateX.toFixed(2)}deg) rotateY(${s.rotateY.toFixed(2)}deg) scale(${s.scale.toFixed(4)})`;
    }

    const sr = shadeRightRefs.current[idx];
    if (sr) sr.style.opacity = s.shadeRight > 0.004 ? s.shadeRight.toFixed(3) : '0';

    const sl = shadeLeftRefs.current[idx];
    if (sl) sl.style.opacity = s.shadeLeft > 0.004 ? s.shadeLeft.toFixed(3) : '0';
  }, []);

  /**
   * Continuous magnetic-lift 3D physics:
   * - The cursor lifts cards smoothly like a wave: highest at the cursor (1.15×),
   *   strictly decreasing with distance from the cursor (1.03× → 0.96× → 0.89× → 0.85× → 0.83×).
   * - Every card (including the hovered card when the cursor moves off its center!)
   *   turns gently toward the cursor via smooth tanh(u), with subtle far-side shading.
   */
  const recomputeFromPoint = useCallback(
    (px: number, py: number) => {
      const total = items.length;
      const targets = targetStatesRef.current;

      for (let idx = 0; idx < total; idx += 1) {
        const slotEl = slotRefs.current[idx];
        if (!slotEl) {
          targets[idx] = { ...REST_STATE };
          continue;
        }

        const rect = slotEl.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
          targets[idx] = { ...REST_STATE };
          continue;
        }

        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;

        // Signed distance in card-width units: u > 0 means cursor is to the RIGHT of this card
        const u = (px - cx) / rect.width;
        const v = Math.max(-1.2, Math.min(1.2, (py - cy) / (rect.height * 0.5)));
        const r = Math.hypot(u, v * 0.35);

        // Smooth strictly-decreasing lift curve: 1.15 at cursor -> ~0.83 at far end
        const lift = 1 / (1 + 1.05 * Math.pow(r, 1.2));
        const scale = 0.78 + 0.37 * lift;

        // Smooth continuous turn toward cursor (works both inside active card & on distant cards)
        // u > 0 (cursor on right) -> rotateY(+) so card turns right toward cursor (far side = RIGHT)
        // u < 0 (cursor on left)  -> rotateY(-) so card turns left toward cursor (far side = LEFT)
        const rotateY = Math.tanh(u * 0.72) * MAX_ROTATE_Y;
        const rotateX = -Math.tanh(v * 0.55) * 4.5 * lift;

        // Keep outer edge cards cleanly inside editorial margins when lifted near edges
        let shiftX = 0;
        if (idx === 0) {
          shiftX = 6 * lift;
        } else if (idx === total - 1) {
          shiftX = -6 * lift;
        } else {
          // Gentle repulsion away from the lifted peak so cards never crowd each other
          shiftX = -Math.sign(u) * Math.min(1, Math.abs(u)) * 5 * Math.exp(-0.7 * Math.abs(u));
        }

        // Subtle shading on the receding (far) side of the 3D turn, proportional to rotation angle
        const shadeIntensity = Math.min(1, Math.abs(rotateY) / MAX_ROTATE_Y);

        targets[idx] = {
          scale,
          rotateY,
          rotateX,
          shiftX,
          shadeRight: rotateY > 0 ? shadeIntensity : 0,
          shadeLeft: rotateY < 0 ? shadeIntensity : 0,
        };
      }
    },
    [items.length],
  );

  const resetTargets = useCallback(() => {
    const targets = targetStatesRef.current;
    for (let idx = 0; idx < targets.length; idx += 1) {
      targets[idx] = { ...REST_STATE };
    }
  }, []);

  const startLoop = useCallback(() => {
    if (rafIdRef.current !== null) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const tick = () => {
      const currents = currentStatesRef.current;
      const targets = targetStatesRef.current;
      let stillMoving = false;

      for (let i = 0; i < currents.length; i += 1) {
        const c = currents[i];
        const t = targets[i];

        if (prefersReduced) {
          c.scale = t.scale;
          c.rotateY = t.rotateY;
          c.rotateX = t.rotateX;
          c.shiftX = t.shiftX;
          c.shadeRight = t.shadeRight;
          c.shadeLeft = t.shadeLeft;
        } else {
          c.scale += (t.scale - c.scale) * LERP_FACTOR;
          c.rotateY += (t.rotateY - c.rotateY) * LERP_FACTOR;
          c.rotateX += (t.rotateX - c.rotateX) * LERP_FACTOR;
          c.shiftX += (t.shiftX - c.shiftX) * LERP_FACTOR;
          c.shadeRight += (t.shadeRight - c.shadeRight) * LERP_FACTOR;
          c.shadeLeft += (t.shadeLeft - c.shadeLeft) * LERP_FACTOR;

          if (
            Math.abs(t.scale - c.scale) > SETTLE_EPS ||
            Math.abs(t.rotateY - c.rotateY) > 0.05 ||
            Math.abs(t.rotateX - c.rotateX) > 0.05 ||
            Math.abs(t.shiftX - c.shiftX) > 0.05 ||
            Math.abs(t.shadeRight - c.shadeRight) > SETTLE_EPS ||
            Math.abs(t.shadeLeft - c.shadeLeft) > SETTLE_EPS
          ) {
            stillMoving = true;
          } else {
            c.scale = t.scale;
            c.rotateY = t.rotateY;
            c.rotateX = t.rotateX;
            c.shiftX = t.shiftX;
            c.shadeRight = t.shadeRight;
            c.shadeLeft = t.shadeLeft;
          }
        }

        applyCardDom(i, c);
      }

      if (stillMoving) {
        rafIdRef.current = requestAnimationFrame(tick);
      } else {
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = requestAnimationFrame(tick);
  }, [applyCardDom]);

  // Sync external text-hover activation (places virtual cursor at the linked card's center)
  useEffect(() => {
    if (pointerPosRef.current !== null) return;

    if (externalActiveIndex !== null) {
      const slotEl = slotRefs.current[externalActiveIndex];
      if (slotEl) {
        const rect = slotEl.getBoundingClientRect();
        recomputeFromPoint(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
        startLoop();
        return;
      }
    }

    resetTargets();
    startLoop();
  }, [externalActiveIndex, recomputeFromPoint, resetTargets, startLoop]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  const positionBadge = useCallback((clientX: number, clientY: number) => {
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
  }, []);

  const handleRowPointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'touch') return;
      pointerPosRef.current = { x: e.clientX, y: e.clientY };
      positionBadge(e.clientX, e.clientY);
      recomputeFromPoint(e.clientX, e.clientY);
      startLoop();
    },
    [positionBadge, recomputeFromPoint, startLoop],
  );

  const handleRowPointerLeave = useCallback(() => {
    pointerPosRef.current = null;
    setHoveredIndex(null);
    if (externalActiveIndex === null) {
      resetTargets();
      startLoop();
    }
  }, [externalActiveIndex, resetTargets, startLoop]);

  if (hoveredIndex !== null && items[hoveredIndex]) {
    lastTitleRef.current = items[hoveredIndex].title;
  }

  return (
    <div
      className="engraving-cards"
      onPointerMove={handleRowPointerMove}
      onPointerLeave={handleRowPointerLeave}
    >
      <div
        className="engraving-cards__row"
        style={{ '--engraving-cols': items.length } as CSSProperties}
      >
        {items.map((item, idx) => {
          const hasActive = activeIndex !== null;
          const isActive = activeIndex === idx;
          const isInactive = hasActive && !isActive;

          return (
            <div
              key={item.id}
              ref={(el) => {
                slotRefs.current[idx] = el;
              }}
              className="engraving-card-slot"
            >
              <button
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                type="button"
                className={`engraving-card${isActive ? ' is-active' : ''}${isInactive ? ' is-inactive' : ''}`}
                aria-label={item.title}
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'touch') {
                    pointerPosRef.current = { x: e.clientX, y: e.clientY };
                    positionBadge(e.clientX, e.clientY);
                    recomputeFromPoint(e.clientX, e.clientY);
                    startLoop();
                    setHoveredIndex(idx);
                  }
                }}
                onFocus={() => {
                  const slotEl = slotRefs.current[idx];
                  if (slotEl) {
                    const rect = slotEl.getBoundingClientRect();
                    recomputeFromPoint(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
                    startLoop();
                  }
                  setHoveredIndex(idx);
                }}
                onBlur={() => {
                  setHoveredIndex((prev) => (prev === idx ? null : prev));
                  if (pointerPosRef.current === null && externalActiveIndex === null) {
                    resetTargets();
                    startLoop();
                  }
                }}
                onClick={() => {
                  const next = hoveredIndex === idx ? null : idx;
                  setHoveredIndex(next);
                  if (next !== null) {
                    const slotEl = slotRefs.current[next];
                    if (slotEl) {
                      const rect = slotEl.getBoundingClientRect();
                      recomputeFromPoint(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
                      startLoop();
                    }
                  } else {
                    pointerPosRef.current = null;
                    resetTargets();
                    startLoop();
                  }
                }}
              >
                <img
                  src={item.src}
                  alt={item.alt}
                  className="engraving-card__img"
                  loading="lazy"
                  draggable={false}
                />
                <span
                  ref={(el) => {
                    shadeRightRefs.current[idx] = el;
                  }}
                  className="engraving-card__shade engraving-card__shade--right"
                  aria-hidden="true"
                />
                <span
                  ref={(el) => {
                    shadeLeftRefs.current[idx] = el;
                  }}
                  className="engraving-card__shade engraving-card__shade--left"
                  aria-hidden="true"
                />
              </button>
            </div>
          );
        })}
      </div>

      <div
        ref={badgeRef}
        className={`engraving-cards__cursor-badge${isBadgeVisible ? ' is-visible' : ''}`}
        aria-hidden="true"
      >
        {lastTitleRef.current}
      </div>
    </div>
  );
}
