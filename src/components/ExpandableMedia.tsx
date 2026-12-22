import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import './ExpandableMedia.css';

interface ExpandableMediaProps {
  aspectRatio: number;
  className?: string;
  children: (ctx: { isExpanded: boolean; toggle: () => void }) => ReactNode;
  /** Unscaled overlay sibling anchored to the stage (top-right corner stays fixed 32x32px). */
  overlay?: (ctx: { isExpanded: boolean; toggle: () => void }) => ReactNode;
}

interface LayoutMetrics {
  fullW: number;
  fullH: number;
  colLeft: number;
  colScale: number;
}

const ANIM_DURATION_MS = 620;

/** Smooth ease-out-quart / quint curve matching cubic-bezier(0.22, 1, 0.36, 1) */
function easeOutQuintic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv * inv;
}

export function ExpandableMedia({
  aspectRatio,
  className = '',
  children,
  overlay,
}: ExpandableMediaProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const probeColRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);

  const metricsRef = useRef<LayoutMetrics>({
    fullW: 1000,
    fullH: 1000 / aspectRatio,
    colLeft: 440,
    colScale: 0.56,
  });

  // Continuous animation progress: 0 = right column, 1 = full longread width
  const progressRef = useRef<number>(0);
  const targetRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);

  const applyVisual = useCallback((p: number) => {
    const stage = stageRef.current;
    const frame = frameRef.current;
    if (!stage || !frame) return;

    const { fullH, colLeft, colScale } = metricsRef.current;
    const curScale = colScale + (1 - colScale) * p;
    const curLeft = colLeft * (1 - p);
    const curHeight = fullH * curScale;

    stage.style.height = `${curHeight.toFixed(2)}px`;
    frame.style.height = `${fullH.toFixed(2)}px`;
    frame.style.transform =
      Math.abs(curScale - 1) < 0.0005 && Math.abs(curLeft) < 0.05
        ? 'translate3d(0, 0, 0) scale(1)'
        : `translate3d(${curLeft.toFixed(2)}px, 0, 0) scale(${curScale.toFixed(5)})`;
  }, []);

  const measure = useCallback(() => {
    const root = rootRef.current;
    const probe = probeColRef.current;
    if (!root || !probe) return;

    const rootRect = root.getBoundingClientRect();
    const probeRect = probe.getBoundingClientRect();
    if (rootRect.width <= 0) return;

    const fullW = rootRect.width;
    const fullH = fullW / aspectRatio;
    const colW = probeRect.width > 0 ? probeRect.width : fullW;
    const colLeft = Math.max(0, probeRect.left - rootRect.left);
    const colScale = Math.min(1, colW / fullW);

    metricsRef.current = { fullW, fullH, colLeft, colScale };
    applyVisual(progressRef.current);
  }, [aspectRatio, applyVisual]);

  // Measure on mount and whenever viewport resizes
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
      targetRef.current = target;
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
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / duration);
        const eased = easeOutQuintic(t);
        const p = startP + delta * eased;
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

  // Escape key collapses cleanly back to the right column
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

  const toggle = useCallback(() => {
    setIsExpanded((prev) => !prev);
  }, []);

  return (
    <div ref={rootRef} className={`expandable-media${className ? ` ${className}` : ''}`}>
      <div className="expandable-media__probe-grid" aria-hidden="true">
        <div ref={probeColRef} className="expandable-media__probe-col" />
      </div>

      <div ref={stageRef} className="expandable-media__stage">
        <div ref={frameRef} className="expandable-media__frame">
          {children({ isExpanded, toggle })}
        </div>
        {overlay && overlay({ isExpanded, toggle })}
      </div>
    </div>
  );
}
