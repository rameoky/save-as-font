import type { HyphaControls, HyphaScaffoldData } from '../workers/hyphaCore';

export interface ScaffoldLetterMeta {
  width: number;
  height: number;
  threshold: number;
  spores: number[][];
  baseVOff: number;
  baseVLen: number;
  baseIOff: number;
  baseILen: number;
  coVOff: number;
  coVLen: number;
  coIOff: number;
  coILen: number;
}

export interface ScaffoldManifest {
  letters: Record<string, ScaffoldLetterMeta>;
}

export interface HyphaWorkerUpdate {
  jobId: number;
  vertices: Float32Array;
  faces: Uint32Array;
  normals: Float32Array;
  dispLo: Float32Array;
  dispHi: Float32Array;
  sections?: Float32Array;
  age: number;
  stillGrowing: boolean;
  subdivided: boolean;
  growthRatio: number;
}

export interface HyphaJobHandle {
  jobId: number;
  chr: string;
  updateControls: (partial: Partial<HyphaControls>) => void;
  setSections: (enabled: boolean) => void;
  pause: () => void;
  resume: () => void;
  cancel: () => void;
}

interface PoolWorker {
  worker: Worker;
  ready: boolean;
}

let cachedAssetsPromise: Promise<{
  manifest: ScaffoldManifest;
  buffer: ArrayBuffer;
  wasmModule: WebAssembly.Module;
}> | null = null;

let pool: PoolWorker[] = [];
let nextWorkerIdx = 0;
let nextJobId = 1;
const jobListeners = new Map<
  number,
  {
    onUpdate: (u: HyphaWorkerUpdate) => void;
    onSections?: (sections: Float32Array) => void;
  }
>();

async function loadHyphaAssets() {
  if (!cachedAssetsPromise) {
    cachedAssetsPromise = (async () => {
      const [manifestRes, binRes, wasmRes] = await Promise.all([
        fetch('/media/hypha/scaffolds.json'),
        fetch('/media/hypha/scaffolds.bin'),
        fetch('/media/hypha/isosurface.wasm'),
      ]);
      if (!manifestRes.ok || !binRes.ok || !wasmRes.ok) {
        throw new Error('Failed to load Hypha assets');
      }

      const manifest = (await manifestRes.json()) as ScaffoldManifest;
      const buffer = await binRes.arrayBuffer();
      const wasmModule =
        typeof WebAssembly.compileStreaming === 'function'
          ? await WebAssembly.compileStreaming(wasmRes.clone()).catch(async () =>
              WebAssembly.compile(await wasmRes.arrayBuffer()),
            )
          : await WebAssembly.compile(await wasmRes.arrayBuffer());

      return { manifest, buffer, wasmModule };
    })();
  }
  return cachedAssetsPromise;
}

function ensurePool(wasmModule: WebAssembly.Module): PoolWorker[] {
  if (pool.length > 0) return pool;
  const hw = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const size = Math.max(2, Math.min(hw, 4));

  for (let i = 0; i < size; i += 1) {
    const worker = new Worker(new URL('../workers/hypha.worker.ts', import.meta.url), {
      type: 'module',
    });
    const entry: PoolWorker = { worker, ready: false };
    worker.addEventListener('message', (ev: MessageEvent) => {
      const data = ev.data;
      if (data.type === 'ready') {
        entry.ready = true;
      } else if (data.type === 'update') {
        const listener = jobListeners.get(data.jobId);
        if (listener) {
          listener.onUpdate(data as HyphaWorkerUpdate);
          if (!data.stillGrowing) {
            jobListeners.delete(data.jobId);
          }
        }
      } else if (data.type === 'sections') {
        const listener = jobListeners.get(data.jobId);
        listener?.onSections?.(data.sections as Float32Array);
      }
    });
    worker.postMessage({ type: 'initWasm', module: wasmModule });
    pool.push(entry);
  }
  return pool;
}

export async function getHyphaManifest(): Promise<ScaffoldManifest> {
  const assets = await loadHyphaAssets();
  return assets.manifest;
}

function buildScaffoldClone(
  chr: string,
  manifest: ScaffoldManifest,
  buffer: ArrayBuffer,
): HyphaScaffoldData {
  const meta = manifest.letters[chr];
  if (!meta) throw new Error(`Missing Hypha scaffold for "${chr}"`);
  // Clone views into transferable buffers so the cached binary stays intact
  const basePositions = new Float32Array(buffer, meta.baseVOff, meta.baseVLen).slice();
  const baseIndices = new Uint32Array(buffer, meta.baseIOff, meta.baseILen).slice();
  const coPositions = new Float32Array(buffer, meta.coVOff, meta.coVLen).slice();
  const coIndices = new Uint32Array(buffer, meta.coIOff, meta.coILen).slice();
  return {
    chr,
    basePositions,
    baseIndices,
    coPositions,
    coIndices,
    threshold: meta.threshold,
    spores: meta.spores,
  };
}

export async function spawnHyphaLetterJob(
  chr: string,
  controls: HyphaControls,
  includeSections: boolean,
  onUpdate: (u: HyphaWorkerUpdate) => void,
  onSections?: (sections: Float32Array) => void,
): Promise<HyphaJobHandle> {
  const { manifest, buffer, wasmModule } = await loadHyphaAssets();
  const workers = ensurePool(wasmModule);
  const slot = workers[nextWorkerIdx++ % workers.length];
  const jobId = nextJobId++;
  const scaffold = buildScaffoldClone(chr, manifest, buffer);

  jobListeners.set(jobId, { onUpdate, onSections });

  slot.worker.postMessage(
    {
      type: 'startJob',
      jobId,
      scaffold,
      controls,
      includeSections,
    },
    [
      scaffold.basePositions.buffer,
      scaffold.baseIndices.buffer,
      scaffold.coPositions.buffer,
      scaffold.coIndices.buffer,
    ],
  );

  return {
    jobId,
    chr,
    updateControls: (partial) => {
      slot.worker.postMessage({ type: 'updateControls', jobId, partial });
    },
    setSections: (enabled) => {
      slot.worker.postMessage({ type: 'setSections', jobId, enabled });
    },
    pause: () => {
      slot.worker.postMessage({ type: 'pauseJob', jobId });
    },
    resume: () => {
      slot.worker.postMessage({ type: 'resumeJob', jobId });
    },
    cancel: () => {
      jobListeners.delete(jobId);
      slot.worker.postMessage({ type: 'cancelJob', jobId });
    },
  };
}
