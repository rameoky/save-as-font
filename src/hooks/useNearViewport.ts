import { useEffect, useState, type RefObject } from 'react';
import {
  isHeroAllReady,
  isHeroInitialReady,
  onHeroAllReady,
  onHeroInitialReady,
} from '../lib/loadPriority';

export type WaitForHeroMode = 'initial' | 'all' | 'none';

export interface UseNearViewportOptions {
  rootMargin?: string;
  waitForHero?: WaitForHeroMode;
  once?: boolean;
  /** Also unlock automatically once all hero fonts have finished loading */
  unlockOnHeroAll?: boolean;
}

function isElementImmediatelyVisible(el: HTMLElement): boolean {
  if (typeof window === 'undefined') return false;
  const rect = el.getBoundingClientRect();
  return rect.top < window.innerHeight + 180 && rect.bottom > -180;
}

/**
 * Gates loading of images, fonts, JSON/WASM payloads, and video embeds by
 * proximity to the viewport AND hero title font readiness so above-the-fold
 * hero fonts always load first with zero network contention.
 */
export function useNearViewport(
  ref: RefObject<HTMLElement | null>,
  options: UseNearViewportOptions = {},
): boolean {
  const {
    rootMargin = '700px 0px 700px 0px',
    waitForHero = 'initial',
    once = true,
    unlockOnHeroAll = false,
  } = options;

  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (once && ready) return;

    const el = ref.current;
    if (!el) return;

    let isNear = false;
    let isImmediate = false;
    let heroInitial = waitForHero === 'none' || isHeroInitialReady();
    let heroAll = isHeroAllReady();
    let active = true;

    const evaluate = () => {
      if (!active) return;

      const unlockedByHeroAll = unlockOnHeroAll && heroAll;
      let heroOk = false;

      if (waitForHero === 'none') {
        heroOk = true;
      } else if (waitForHero === 'initial') {
        heroOk = heroInitial;
      } else {
        // 'all': wait for all hero fonts unless user scrolled straight to this element
        heroOk = heroAll || isImmediate;
      }

      const next = unlockedByHeroAll || (isNear && heroOk);
      if (next) {
        setReady(true);
        if (once) {
          cleanup();
        }
      } else if (!once) {
        setReady(false);
      }
    };

    const unsubInitial =
      waitForHero === 'initial' && !heroInitial
        ? onHeroInitialReady(() => {
            heroInitial = true;
            evaluate();
          })
        : () => {};

    const unsubAll =
      (waitForHero === 'all' || unlockOnHeroAll) && !heroAll
        ? onHeroAllReady(() => {
            heroAll = true;
            evaluate();
          })
        : () => {};

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              isNear = true;
              isImmediate = isElementImmediatelyVisible(el);
            } else if (!once) {
              isNear = false;
              isImmediate = false;
            }
          }
          evaluate();
        },
        { rootMargin },
      );
      io.observe(el);
    } else {
      isNear = true;
      isImmediate = true;
      evaluate();
    }

    // Immediate check in case element is already visible on mount
    if (isElementImmediatelyVisible(el)) {
      isNear = true;
      isImmediate = true;
      evaluate();
    }

    const cleanup = () => {
      active = false;
      io?.disconnect();
      io = null;
      unsubInitial();
      unsubAll();
    };

    return cleanup;
  }, [ref, rootMargin, waitForHero, once, unlockOnHeroAll, ready]);

  return ready;
}
