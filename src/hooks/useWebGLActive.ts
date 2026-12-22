import { useEffect, useState, type RefObject } from 'react';

/**
 * Keeps a WebGL context alive ONLY while its host element is within `rootMargin`
 * of the viewport (default ±1000px). Prevents exceeding Chromium's active WebGL
 * context limit (8–16 contexts) on long interactive articles and dramatically
 * reduces idle GPU memory usage.
 */
export function useWebGLActive(
  ref: RefObject<HTMLElement | null>,
  rootMargin = '1000px 0px 1000px 0px',
): boolean {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setActive(true);
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setActive(entry.isIntersecting);
        }
      },
      { rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, rootMargin]);

  return active;
}
