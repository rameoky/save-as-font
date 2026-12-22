/**
 * Global loading-priority coordinator so the hero title fonts and UI fonts
 * always win the network pipe at t = 0 before below-the-fold sections start
 * downloading heavy images, JSONs, WebGL textures, WASM, or videos.
 */

type Listener = () => void;

const INITIAL_FAILSAFE_MS = 2500;
const ALL_FAILSAFE_MS = 8000;

let heroInitialReady = false;
let heroAllReady = false;
let failsafesStarted = false;

const initialListeners = new Set<Listener>();
const allListeners = new Set<Listener>();
const loadedTitleFamilies = new Set<string>();

function ensureFailsafes() {
  if (failsafesStarted || typeof window === 'undefined') return;
  failsafesStarted = true;

  window.setTimeout(() => {
    if (!heroInitialReady) markHeroInitialReady();
  }, INITIAL_FAILSAFE_MS);

  window.setTimeout(() => {
    if (!heroAllReady) markHeroAllReady();
  }, ALL_FAILSAFE_MS);
}

export function isHeroInitialReady(): boolean {
  ensureFailsafes();
  return heroInitialReady;
}

export function isHeroAllReady(): boolean {
  ensureFailsafes();
  return heroAllReady;
}

export function markHeroInitialReady(): void {
  if (heroInitialReady) return;
  heroInitialReady = true;
  for (const cb of initialListeners) cb();
  initialListeners.clear();
}

export function markHeroAllReady(): void {
  if (!heroInitialReady) {
    markHeroInitialReady();
  }
  if (heroAllReady) return;
  heroAllReady = true;
  for (const cb of allListeners) cb();
  allListeners.clear();
}

export function onHeroInitialReady(cb: Listener): () => void {
  ensureFailsafes();
  if (heroInitialReady) {
    cb();
    return () => {};
  }
  initialListeners.add(cb);
  return () => {
    initialListeners.delete(cb);
  };
}

export function onHeroAllReady(cb: Listener): () => void {
  ensureFailsafes();
  if (heroAllReady) {
    cb();
    return () => {};
  }
  allListeners.add(cb);
  return () => {
    allListeners.delete(cb);
  };
}

export function markTitleFontLoaded(family: string): void {
  loadedTitleFamilies.add(family);
}

export function isTitleFontLoaded(family: string): boolean {
  return loadedTitleFamilies.has(family);
}

export function isCutReady(cssFamilies: string[]): boolean {
  return cssFamilies.every((family) => loadedTitleFamilies.has(family));
}
