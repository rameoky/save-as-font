import { useEffect, useState, type RefObject } from 'react';
import { isHeroInitialReady, onHeroInitialReady } from '../lib/loadPriority';

/**
 * Keeps a WebGL context alive ONLY while its host element is within `rootMargin`
 * of the viewport (default ±900px) and — by default — after the initial hero
 * title fonts have loaded so WebGL textures never contend with the hero title.
 */
export function useWebGLActive(
  ref: RefObject<HTMLElement | null>,
  rootMargin = '900px 0px 900px 0px',
  waitForHero: 'initial' | 'none' = 'initial',
): boolean {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      if (waitForHero === 'none' || isHeroInitialReady()) {
        setActive(true);
        return;
      }
      return onHeroInitialReady(() => setActive(true));
    }

    let intersecting = false;
    let heroOk = waitForHero === 'none' || isHeroInitialReady();

    const sync = () => {
      setActive(intersecting && heroOk);
    };

    const unsub =
      waitForHero === 'initial' && !heroOk
        ? onHeroInitialReady(() => {
            heroOk = true;
            sync();
          })
        : () => {};

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          intersecting = entry.isIntersecting;
        }
        sync();
      },
      { rootMargin },
    );
    io.observe(el);

    return () => {
      unsub();
      io.disconnect();
    };
  }, [ref, rootMargin, waitForHero]);

  return active;
}
