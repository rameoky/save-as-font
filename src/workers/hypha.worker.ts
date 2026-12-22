import {
  HyphaSimulation,
  type HyphaControls,
  type HyphaScaffoldData,
  type WasmIsoExports,
} from './hyphaCore';

type WorkerInMessage =
  | { type: 'initWasm'; module: WebAssembly.Module }
  | {
      type: 'startJob';
      jobId: number;
      scaffold: HyphaScaffoldData;
      controls: HyphaControls;
      includeSections: boolean;
    }
  | { type: 'updateControls'; jobId: number; partial: Partial<HyphaControls> }
  | { type: 'setSections'; jobId: number; enabled: boolean }
  | { type: 'pauseJob'; jobId: number }
  | { type: 'resumeJob'; jobId: number }
  | { type: 'cancelJob'; jobId: number };

interface ActiveJob {
  sim: HyphaSimulation;
  paused: boolean;
  includeSections: boolean;
  stepsPerTick: number;
}

let wasmExports: WasmIsoExports | null = null;
const jobs = new Map<number, ActiveJob>();
let tickTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleTick(): void {
  if (tickTimer !== null || jobs.size === 0 || !wasmExports) return;
  tickTimer = setTimeout(runTick, 0);
}

function runTick(): void {
  tickTimer = null;
  if (!wasmExports || jobs.size === 0) return;

  for (const [jobId, job] of jobs.entries()) {
    if (job.paused || !job.sim.stillGrowing) continue;

    // Batch multiple growth steps per tick (matches calculateIsosurfaceEvery=10)
    for (let s = 0; s < job.stepsPerTick; s += 1) {
      job.sim.step();
    }

    const res = job.sim.computeIsosurface(wasmExports, job.includeSections);
    if (res) {
      if (!res.stillGrowing && !res.sections) {
        res.sections = job.sim.exportSectionsBuffer();
      }
      const transfers: ArrayBuffer[] = [
        res.vertices.buffer as ArrayBuffer,
        res.faces.buffer as ArrayBuffer,
        res.normals.buffer as ArrayBuffer,
        res.dispLo.buffer as ArrayBuffer,
      ];
      if (res.dispHi.buffer !== res.dispLo.buffer) {
        transfers.push(res.dispHi.buffer as ArrayBuffer);
      }
      if (res.sections) {
        transfers.push(res.sections.buffer as ArrayBuffer);
      }
      self.postMessage(
        {
          type: 'update',
          jobId,
          vertices: res.vertices,
          faces: res.faces,
          normals: res.normals,
          dispLo: res.dispLo,
          dispHi: res.dispHi,
          sections: res.sections,
          age: res.age,
          stillGrowing: res.stillGrowing,
          subdivided: res.subdivided,
          growthRatio: res.growthRatio,
        },
        { transfer: transfers },
      );

      if (!res.stillGrowing) {
        jobs.delete(jobId);
      }
    }
  }

  // Keep ticking if any non-paused job remains
  for (const job of jobs.values()) {
    if (!job.paused && job.sim.stillGrowing) {
      scheduleTick();
      break;
    }
  }
}

self.addEventListener('message', (ev: MessageEvent<WorkerInMessage>) => {
  const msg = ev.data;
  switch (msg.type) {
    case 'initWasm': {
      void WebAssembly.instantiate(msg.module, {
        './index_bg.js': {
          __wbindgen_throw: (ptr: number, len: number) => {
            if (!wasmExports) throw new Error('Hypha WASM error');
            const bytes = new Uint8Array(wasmExports.memory.buffer, ptr, len);
            throw new Error(new TextDecoder('utf-8').decode(bytes));
          },
        },
      }).then((instance) => {
        wasmExports = instance.exports as unknown as WasmIsoExports;
        self.postMessage({ type: 'ready' });
        scheduleTick();
      });
      break;
    }
    case 'startJob': {
      const sim = new HyphaSimulation(msg.scaffold, msg.controls);
      jobs.set(msg.jobId, {
        sim,
        paused: false,
        includeSections: msg.includeSections,
        stepsPerTick: Math.max(1, msg.controls.calculateIsosurfaceEvery),
      });
      scheduleTick();
      break;
    }
    case 'updateControls': {
      const job = jobs.get(msg.jobId);
      if (job) {
        job.sim.updateControls(msg.partial);
      }
      break;
    }
    case 'setSections': {
      const job = jobs.get(msg.jobId);
      if (job) {
        job.includeSections = msg.enabled;
        if (msg.enabled) {
          const sections = job.sim.exportSectionsBuffer();
          self.postMessage(
            { type: 'sections', jobId: msg.jobId, sections },
            { transfer: [sections.buffer as ArrayBuffer] },
          );
        }
      }
      break;
    }
    case 'pauseJob': {
      const job = jobs.get(msg.jobId);
      if (job) job.paused = true;
      break;
    }
    case 'resumeJob': {
      const job = jobs.get(msg.jobId);
      if (job) {
        job.paused = false;
        scheduleTick();
      }
      break;
    }
    case 'cancelJob': {
      jobs.delete(msg.jobId);
      break;
    }
  }
});
