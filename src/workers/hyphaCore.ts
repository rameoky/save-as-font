/**
 * Ultra-optimized, zero-allocation TypeScript port of Pentagram & Counterpoint
 * Studio's Hypha mycelium growth simulation, BVH substrate queries, spatial
 * field grid, Rust/WASM isosurface bridge, and 2-pass Loop subdivision.
 *
 * Zero Three.js or DOM dependencies so it runs identically inside Web Workers
 * and Node.js benchmarks.
 */

export interface HyphaControls {
  substrateMode: 'band' | 'infinite';
  substrateStrength: number;
  randomComponent: number;
  neighbourhoodRadius: number;
  branchingDensity: number;
  growingDensity: number;
  maxGrowingAge: number;
  maxBranchingAge: number;
  autotropismOn: boolean;
  autotropismImpact: number;
  tropismInertia: number;
  gravitropismOn: boolean;
  gravitropismAngle: number;
  gravitropismImpact: number;
  chargeUnitLength: number;
  escapeProbability: number;
  isosurfaceRadiusMin: number;
  isosurfaceRadiusMax: number;
  isosurfaceNeighbourhood: number;
  isosurfaceExpansionAge: number;
  calculateIsosurfaceEvery: number;
  maxTotalGrowingAge: number;
  displacementNoiseScale: [number, number, number];
  displacementDirection: [number, number, number];
  baseMesoScale: [number, number, number];
}

export interface HyphaScaffoldData {
  chr: string;
  basePositions: Float32Array;
  baseIndices: Uint32Array;
  coPositions: Float32Array;
  coIndices: Uint32Array;
  threshold: number;
  spores: number[][];
}

export interface HyphaMeshResult {
  vertices: Float32Array;
  faces: Uint32Array;
  normals: Float32Array;
  dispLo: Float32Array;
  dispHi: Float32Array;
  age: number;
  stillGrowing: boolean;
  subdivided: boolean;
  sections?: Float32Array;
  growthRatio: number;
}

export interface WasmIsoExports {
  memory: WebAssembly.Memory;
  __wbindgen_malloc: (size: number) => number;
  __wbg_isosurface_free: (ptr: number) => void;
  calculate_isosurface: (
    resolution: number,
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number,
    rMin: number,
    rMax: number,
    expansionAge: number,
    neighbourhood: number,
    sectionsPtr: number,
    sectionsLen: number,
    testPtr: number,
    testLen: number,
  ) => number;
  isosurface_vertices_ptr: (ptr: number) => number;
  isosurface_vertices_length: (ptr: number) => number;
  isosurface_faces_ptr: (ptr: number) => number;
  isosurface_faces_length: (ptr: number) => number;
  isosurface_vertex_normals_ptr: (ptr: number) => number;
  isosurface_vertex_normals_length: (ptr: number) => number;
  isosurface_growth_test_hits_ptr: (ptr: number) => number;
  isosurface_growth_test_hits_length: (ptr: number) => number;
}

export function createDefaultHyphaControls(chr: string, mutation = 0.25): HyphaControls {
  const s = 50 + Math.random() * 110;
  return {
    substrateMode: 'infinite',
    substrateStrength: 0.01,
    randomComponent: 0.1,
    neighbourhoodRadius: 16,
    branchingDensity: 1.5,
    growingDensity: 20,
    maxGrowingAge: 98,
    maxBranchingAge: 120,
    autotropismOn: true,
    autotropismImpact: -1,
    tropismInertia: 0.1,
    gravitropismOn: true,
    gravitropismAngle: Math.floor(Math.random() * 361),
    gravitropismImpact: chr === 'custom' ? 0 : 0.002,
    chargeUnitLength: 20,
    escapeProbability: mutation,
    isosurfaceRadiusMin: 5,
    isosurfaceRadiusMax: 25,
    isosurfaceNeighbourhood: 1,
    isosurfaceExpansionAge: 300,
    calculateIsosurfaceEvery: 20,
    maxTotalGrowingAge: 900,
    displacementNoiseScale: [s * 0.3, s * 0.4, s * 0.3],
    displacementDirection: [
      (Math.random() - 0.5) * 10,
      (Math.random() - 0.5) * 10,
      (Math.random() - 0.5) * 10,
    ],
    baseMesoScale: [
      120 + Math.random() * 180,
      120 + Math.random() * 180,
      120 + Math.random() * 180,
    ],
  };
}

// ============================================================================
// 1. Flat-array Triangle BVH (zero allocations during raycast & closest-point)
// ============================================================================

const BVH_LEAF_SIZE = 4;
const RAY_INV_SQRT3 = 1 / Math.sqrt(3); // normalized (1, 1, 1) matching wh.raycastDirection

export class FlatTriangleBVH {
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
  readonly triOrder: Int32Array;
  readonly minX: number;
  readonly minY: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly maxZ: number;

  // Packed node layout: 6 floats bbox + 2 ints (left/offset, rightOrNegCount)
  private readonly nodeBounds: Float32Array;
  private readonly nodeMeta: Int32Array; // [i*2] = leftNode or triStart, [i*2+1] = rightNode (>=0) or -triCount (<0)
  private readonly nodeCount: number;
  private readonly stack = new Int32Array(64);
  private readonly distStack = new Float32Array(64);

  constructor(positions: Float32Array, indices: Uint32Array) {
    this.positions = positions;
    this.indices = indices;
    const triCount = (indices.length / 3) | 0;
    this.triOrder = new Int32Array(triCount);

    const triMinX = new Float32Array(triCount);
    const triMinY = new Float32Array(triCount);
    const triMinZ = new Float32Array(triCount);
    const triMaxX = new Float32Array(triCount);
    const triMaxY = new Float32Array(triCount);
    const triMaxZ = new Float32Array(triCount);
    const triCenX = new Float32Array(triCount);
    const triCenY = new Float32Array(triCount);
    const triCenZ = new Float32Array(triCount);

    let gMinX = Infinity;
    let gMinY = Infinity;
    let gMinZ = Infinity;
    let gMaxX = -Infinity;
    let gMaxY = -Infinity;
    let gMaxZ = -Infinity;

    for (let t = 0; t < triCount; t += 1) {
      this.triOrder[t] = t;
      const i0 = indices[t * 3] * 3;
      const i1 = indices[t * 3 + 1] * 3;
      const i2 = indices[t * 3 + 2] * 3;
      const ax = positions[i0];
      const ay = positions[i0 + 1];
      const az = positions[i0 + 2];
      const bx = positions[i1];
      const by = positions[i1 + 1];
      const bz = positions[i1 + 2];
      const cx = positions[i2];
      const cy = positions[i2 + 1];
      const cz = positions[i2 + 2];

      const lx = ax < bx ? (ax < cx ? ax : cx) : bx < cx ? bx : cx;
      const ly = ay < by ? (ay < cy ? ay : cy) : by < cy ? by : cy;
      const lz = az < bz ? (az < cz ? az : cz) : bz < cz ? bz : cz;
      const hx = ax > bx ? (ax > cx ? ax : cx) : bx > cx ? bx : cx;
      const hy = ay > by ? (ay > cy ? ay : cy) : by > cy ? by : cy;
      const hz = az > bz ? (az > cz ? az : cz) : bz > cz ? bz : cz;

      triMinX[t] = lx;
      triMinY[t] = ly;
      triMinZ[t] = lz;
      triMaxX[t] = hx;
      triMaxY[t] = hy;
      triMaxZ[t] = hz;
      triCenX[t] = (lx + hx) * 0.5;
      triCenY[t] = (ly + hy) * 0.5;
      triCenZ[t] = (lz + hz) * 0.5;

      if (lx < gMinX) gMinX = lx;
      if (ly < gMinY) gMinY = ly;
      if (lz < gMinZ) gMinZ = lz;
      if (hx > gMaxX) gMaxX = hx;
      if (hy > gMaxY) gMaxY = hy;
      if (hz > gMaxZ) gMaxZ = hz;
    }

    this.minX = gMinX;
    this.minY = gMinY;
    this.minZ = gMinZ;
    this.maxX = gMaxX;
    this.maxY = gMaxY;
    this.maxZ = gMaxZ;

    const maxNodes = Math.max(1, triCount * 2);
    this.nodeBounds = new Float32Array(maxNodes * 6);
    this.nodeMeta = new Int32Array(maxNodes * 2);
    let nextNode = 0;

    const build = (start: number, end: number): number => {
      const nodeIdx = nextNode++;
      let lx = Infinity;
      let ly = Infinity;
      let lz = Infinity;
      let hx = -Infinity;
      let hy = -Infinity;
      let hz = -Infinity;

      let clx = Infinity;
      let cly = Infinity;
      let clz = Infinity;
      let chx = -Infinity;
      let chy = -Infinity;
      let chz = -Infinity;

      for (let i = start; i < end; i += 1) {
        const t = this.triOrder[i];
        if (triMinX[t] < lx) lx = triMinX[t];
        if (triMinY[t] < ly) ly = triMinY[t];
        if (triMinZ[t] < lz) lz = triMinZ[t];
        if (triMaxX[t] > hx) hx = triMaxX[t];
        if (triMaxY[t] > hy) hy = triMaxY[t];
        if (triMaxZ[t] > hz) hz = triMaxZ[t];

        const mx = triCenX[t];
        const my = triCenY[t];
        const mz = triCenZ[t];
        if (mx < clx) clx = mx;
        if (my < cly) cly = my;
        if (mz < clz) clz = mz;
        if (mx > chx) chx = mx;
        if (my > chy) chy = my;
        if (mz > chz) chz = mz;
      }

      const bOff = nodeIdx * 6;
      this.nodeBounds[bOff] = lx;
      this.nodeBounds[bOff + 1] = ly;
      this.nodeBounds[bOff + 2] = lz;
      this.nodeBounds[bOff + 3] = hx;
      this.nodeBounds[bOff + 4] = hy;
      this.nodeBounds[bOff + 5] = hz;

      const count = end - start;
      if (count <= BVH_LEAF_SIZE) {
        this.nodeMeta[nodeIdx * 2] = start;
        this.nodeMeta[nodeIdx * 2 + 1] = -count;
        return nodeIdx;
      }

      const dx = chx - clx;
      const dy = chy - cly;
      const dz = chz - clz;
      const cenArr = dx >= dy && dx >= dz ? triCenX : dy >= dz ? triCenY : triCenZ;
      const splitVal =
        dx >= dy && dx >= dz ? (clx + chx) * 0.5 : dy >= dz ? (cly + chy) * 0.5 : (clz + chz) * 0.5;

      // In-place Hoare partition around centroid midpoint
      let l = start;
      let r = end - 1;
      while (l <= r) {
        if (cenArr[this.triOrder[l]] < splitVal) {
          l += 1;
        } else {
          const tmp = this.triOrder[l];
          this.triOrder[l] = this.triOrder[r];
          this.triOrder[r] = tmp;
          r -= 1;
        }
      }
      if (l === start || l === end) {
        l = (start + end) >> 1;
      }

      const leftIdx = build(start, l);
      const rightIdx = build(l, end);
      this.nodeMeta[nodeIdx * 2] = leftIdx;
      this.nodeMeta[nodeIdx * 2 + 1] = rightIdx;
      return nodeIdx;
    };

    if (triCount > 0) build(0, triCount);
    this.nodeCount = nextNode;
  }

  /**
   * Returns ray-mesh intersection parity (true = odd hits = inside closed mesh)
   * along normalized direction (dx, dy, dz). Zero heap allocations.
   */
  raycastOddHits(
    ox: number,
    oy: number,
    oz: number,
    dx = RAY_INV_SQRT3,
    dy = RAY_INV_SQRT3,
    dz = RAY_INV_SQRT3,
  ): boolean {
    if (this.nodeCount === 0) return false;
    const invX = 1 / dx;
    const invY = 1 / dy;
    const invZ = 1 / dz;
    const nb = this.nodeBounds;
    const nm = this.nodeMeta;
    const pos = this.positions;
    const idx = this.indices;
    const order = this.triOrder;
    const stack = this.stack;

    let sp = 0;
    stack[sp++] = 0;
    let hits = 0;

    while (sp > 0) {
      const node = stack[--sp];
      const bo = node * 6;

      let tx1 = (nb[bo] - ox) * invX;
      let tx2 = (nb[bo + 3] - ox) * invX;
      let tmin = tx1 < tx2 ? tx1 : tx2;
      let tmax = tx1 > tx2 ? tx1 : tx2;

      const ty1 = (nb[bo + 1] - oy) * invY;
      const ty2 = (nb[bo + 4] - oy) * invY;
      const tymin = ty1 < ty2 ? ty1 : ty2;
      const tymax = ty1 > ty2 ? ty1 : ty2;
      if (tymin > tmin) tmin = tymin;
      if (tymax < tmax) tmax = tymax;

      const tz1 = (nb[bo + 2] - oz) * invZ;
      const tz2 = (nb[bo + 5] - oz) * invZ;
      const tzmin = tz1 < tz2 ? tz1 : tz2;
      const tzmax = tz1 > tz2 ? tz1 : tz2;
      if (tzmin > tmin) tmin = tzmin;
      if (tzmax < tmax) tmax = tzmax;

      if (tmax < tmin || tmax < 0) continue;

      const meta0 = nm[node * 2];
      const meta1 = nm[node * 2 + 1];
      if (meta1 < 0) {
        const end = meta0 - meta1;
        for (let k = meta0; k < end; k += 1) {
          const t3 = order[k] * 3;
          const ia = idx[t3] * 3;
          const ib = idx[t3 + 1] * 3;
          const ic = idx[t3 + 2] * 3;

          const ax = pos[ia];
          const ay = pos[ia + 1];
          const az = pos[ia + 2];
          const e1x = pos[ib] - ax;
          const e1y = pos[ib + 1] - ay;
          const e1z = pos[ib + 2] - az;
          const e2x = pos[ic] - ax;
          const e2y = pos[ic + 1] - ay;
          const e2z = pos[ic + 2] - az;

          const px = dy * e2z - dz * e2y;
          const py = dz * e2x - dx * e2z;
          const pz = dx * e2y - dy * e2x;
          const det = e1x * px + e1y * py + e1z * pz;
          if (det > -1e-7 && det < 1e-7) continue;

          const invDet = 1 / det;
          const tx = ox - ax;
          const ty = oy - ay;
          const tz = oz - az;
          const u = (tx * px + ty * py + tz * pz) * invDet;
          if (u < 0 || u > 1) continue;

          const qx = ty * e1z - tz * e1y;
          const qy = tz * e1x - tx * e1z;
          const qz = tx * e1y - ty * e1x;
          const v = (dx * qx + dy * qy + dz * qz) * invDet;
          if (v < 0 || u + v > 1) continue;

          const tHit = (e2x * qx + e2y * qy + e2z * qz) * invDet;
          if (tHit >= 0) hits ^= 1;
        }
      } else {
        stack[sp++] = meta0;
        stack[sp++] = meta1;
      }
    }

    return hits === 1;
  }

  /**
   * Computes exact squared distance and closest point on mesh surface to (px, py, pz).
   * Writes closest point into out[0..2] and returns dSq.
   */
  closestPoint(px: number, py: number, pz: number, out: Float32Array): number {
    if (this.nodeCount === 0) return Infinity;
    const nb = this.nodeBounds;
    const nm = this.nodeMeta;
    const pos = this.positions;
    const idx = this.indices;
    const order = this.triOrder;
    const stack = this.stack;
    const dStack = this.distStack;

    const boxDistSq = (bo: number): number => {
      let d = 0;
      if (px < nb[bo]) {
        const t = nb[bo] - px;
        d += t * t;
      } else if (px > nb[bo + 3]) {
        const t = px - nb[bo + 3];
        d += t * t;
      }
      if (py < nb[bo + 1]) {
        const t = nb[bo + 1] - py;
        d += t * t;
      } else if (py > nb[bo + 4]) {
        const t = py - nb[bo + 4];
        d += t * t;
      }
      if (pz < nb[bo + 2]) {
        const t = nb[bo + 2] - pz;
        d += t * t;
      } else if (pz > nb[bo + 5]) {
        const t = pz - nb[bo + 5];
        d += t * t;
      }
      return d;
    };

    let bestDistSq = Infinity;
    let bxOut = 0;
    let byOut = 0;
    let bzOut = 0;

    let sp = 0;
    stack[sp] = 0;
    dStack[sp] = boxDistSq(0);
    sp += 1;

    while (sp > 0) {
      sp -= 1;
      if (dStack[sp] >= bestDistSq) continue;
      const node = stack[sp];
      const meta0 = nm[node * 2];
      const meta1 = nm[node * 2 + 1];

      if (meta1 < 0) {
        const end = meta0 - meta1;
        for (let k = meta0; k < end; k += 1) {
          const t3 = order[k] * 3;
          const ia = idx[t3] * 3;
          const ib = idx[t3 + 1] * 3;
          const ic = idx[t3 + 2] * 3;

          const ax = pos[ia];
          const ay = pos[ia + 1];
          const az = pos[ia + 2];
          const bx = pos[ib];
          const by = pos[ib + 1];
          const bz = pos[ib + 2];
          const cx = pos[ic];
          const cy = pos[ic + 1];
          const cz = pos[ic + 2];

          // Ericson Real-Time Collision Detection: closest point on triangle
          const abx = bx - ax;
          const aby = by - ay;
          const abz = bz - az;
          const acx = cx - ax;
          const acy = cy - ay;
          const acz = cz - az;
          const apx = px - ax;
          const apy = py - ay;
          const apz = pz - az;

          let qx: number;
          let qy: number;
          let qz: number;

          const d1 = abx * apx + aby * apy + abz * apz;
          const d2 = acx * apx + acy * apy + acz * apz;
          if (d1 <= 0 && d2 <= 0) {
            qx = ax;
            qy = ay;
            qz = az;
          } else {
            const bpx = px - bx;
            const bpy = py - by;
            const bpz = pz - bz;
            const d3 = abx * bpx + aby * bpy + abz * bpz;
            const d4 = acx * bpx + acy * bpy + acz * bpz;
            if (d3 >= 0 && d4 <= d3) {
              qx = bx;
              qy = by;
              qz = bz;
            } else {
              const vc = d1 * d4 - d3 * d2;
              if (vc <= 0 && d1 >= 0 && d3 <= 0) {
                const v = d1 / (d1 - d3);
                qx = ax + v * abx;
                qy = ay + v * aby;
                qz = az + v * abz;
              } else {
                const cpx = px - cx;
                const cpy = py - cy;
                const cpz = pz - cz;
                const d5 = abx * cpx + aby * cpy + abz * cpz;
                const d6 = acx * cpx + acy * cpy + acz * cpz;
                if (d6 >= 0 && d5 <= d6) {
                  qx = cx;
                  qy = cy;
                  qz = cz;
                } else {
                  const vb = d5 * d2 - d1 * d6;
                  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
                    const w = d2 / (d2 - d6);
                    qx = ax + w * acx;
                    qy = ay + w * acy;
                    qz = az + w * acz;
                  } else {
                    const va = d3 * d6 - d5 * d4;
                    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
                      const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
                      qx = bx + w * (cx - bx);
                      qy = by + w * (cy - by);
                      qz = bz + w * (cz - bz);
                    } else {
                      const denom = 1 / (va + vb + vc);
                      const v = vb * denom;
                      const w = vc * denom;
                      qx = ax + abx * v + acx * w;
                      qy = ay + aby * v + acy * w;
                      qz = az + abz * v + acz * w;
                    }
                  }
                }
              }
            }
          }

          const dx = px - qx;
          const dy = py - qy;
          const dz = pz - qz;
          const dSq = dx * dx + dy * dy + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bxOut = qx;
            byOut = qy;
            bzOut = qz;
          }
        }
      } else {
        const dl = boxDistSq(meta0 * 6);
        const dr = boxDistSq(meta1 * 6);
        // Push farther child first so nearer child pops first for tighter pruning
        if (dl < dr) {
          if (dr < bestDistSq) {
            stack[sp] = meta1;
            dStack[sp] = dr;
            sp += 1;
          }
          if (dl < bestDistSq) {
            stack[sp] = meta0;
            dStack[sp] = dl;
            sp += 1;
          }
        } else {
          if (dl < bestDistSq) {
            stack[sp] = meta0;
            dStack[sp] = dl;
            sp += 1;
          }
          if (dr < bestDistSq) {
            stack[sp] = meta1;
            dStack[sp] = dr;
            sp += 1;
          }
        }
      }
    }

    out[0] = bxOut;
    out[1] = byOut;
    out[2] = bzOut;
    return bestDistSq;
  }
}

// ============================================================================
// 2. Flat 3D Uniform Spatial Hash Grid (replaces per-step RBush3D rebuild)
// ============================================================================

const GRID_CELL_SIZE = 40;
const GRID_INV_CELL = 1 / GRID_CELL_SIZE;
const GRID_HASH_SIZE = 4096;
const GRID_HASH_MASK = GRID_HASH_SIZE - 1;

function hashCell(cx: number, cy: number, cz: number): number {
  return (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(cz, 83492791)) & GRID_HASH_MASK;
}

class SpatialFieldGrid {
  private capacity = 2048;
  private count = 0;
  private ax = new Float32Array(this.capacity);
  private ay = new Float32Array(this.capacity);
  private az = new Float32Array(this.capacity);
  private bx = new Float32Array(this.capacity);
  private by = new Float32Array(this.capacity);
  private bz = new Float32Array(this.capacity);
  private mx = new Float32Array(this.capacity);
  private my = new Float32Array(this.capacity);
  private mz = new Float32Array(this.capacity);
  private vx = new Float32Array(this.capacity);
  private vy = new Float32Array(this.capacity);
  private vz = new Float32Array(this.capacity);
  private lcu = new Float32Array(this.capacity);
  private sid = new Int32Array(this.capacity);
  private next = new Int32Array(this.capacity);
  private head = new Int32Array(GRID_HASH_SIZE);

  reset(): void {
    this.count = 0;
    this.head.fill(-1);
  }

  private grow(): void {
    const nextCap = this.capacity * 2;
    const growF = (src: Float32Array): Float32Array<ArrayBuffer> => {
      const dst = new Float32Array(nextCap);
      dst.set(src);
      return dst;
    };
    const growI = (src: Int32Array): Int32Array<ArrayBuffer> => {
      const dst = new Int32Array(nextCap);
      dst.set(src);
      return dst;
    };
    this.ax = growF(this.ax);
    this.ay = growF(this.ay);
    this.az = growF(this.az);
    this.bx = growF(this.bx);
    this.by = growF(this.by);
    this.bz = growF(this.bz);
    this.mx = growF(this.mx);
    this.my = growF(this.my);
    this.mz = growF(this.mz);
    this.vx = growF(this.vx);
    this.vy = growF(this.vy);
    this.vz = growF(this.vz);
    this.lcu = growF(this.lcu);
    this.sid = growI(this.sid);
    this.next = growI(this.next);
    this.capacity = nextCap;
  }

  insert(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    chargeUnitLength: number,
    sectionId: number,
  ): void {
    if (this.count >= this.capacity) this.grow();
    const i = this.count++;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);

    this.ax[i] = x0;
    this.ay[i] = y0;
    this.az[i] = z0;
    this.bx[i] = x1;
    this.by[i] = y1;
    this.bz[i] = z1;
    this.mx[i] = (x0 + x1) * 0.5;
    this.my[i] = (y0 + y1) * 0.5;
    this.mz[i] = (z0 + z1) * 0.5;
    this.vx[i] = dx;
    this.vy[i] = dy;
    this.vz[i] = dz;
    this.lcu[i] = len / chargeUnitLength;
    this.sid[i] = sectionId;

    const h = hashCell(
      Math.floor(x0 * GRID_INV_CELL),
      Math.floor(y0 * GRID_INV_CELL),
      Math.floor(z0 * GRID_INV_CELL),
    );
    this.next[i] = this.head[h];
    this.head[h] = i;
  }

  /**
   * Evaluates exact accumulated autotropism field & gradient within ±40 units
   * (matching Y.findField + Y.moveGrad in original worker), while skipping
   * the querying section itself and zero-distance branch-junction singularities.
   * Writes [field, gx, gy, gz] into out[0..3].
   */
  evalFieldAndGrad(
    px: number,
    py: number,
    pz: number,
    selfId: number,
    out: Float64Array,
  ): void {
    let field = 0;
    let gx = 0;
    let gy = 0;
    let gz = 0;

    const cx = Math.floor(px * GRID_INV_CELL);
    const cy = Math.floor(py * GRID_INV_CELL);
    const cz = Math.floor(pz * GRID_INV_CELL);

    const head = this.head;
    const next = this.next;
    const sidArr = this.sid;
    const axArr = this.ax;
    const ayArr = this.ay;
    const azArr = this.az;
    const bxArr = this.bx;
    const byArr = this.by;
    const bzArr = this.bz;
    const mxArr = this.mx;
    const myArr = this.my;
    const mzArr = this.mz;
    const vxArr = this.vx;
    const vyArr = this.vy;
    const vzArr = this.vz;
    const lcuArr = this.lcu;

    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          let i = head[hashCell(cx + dx, cy + dy, cz + dz)];
          while (i !== -1) {
            if (sidArr[i] === selfId) {
              i = next[i];
              continue;
            }
            const x0 = axArr[i];
            const y0 = ayArr[i];
            const z0 = azArr[i];
            const adx = px - x0;
            const ady = py - y0;
            const adz = pz - z0;

            if (
              adx >= -GRID_CELL_SIZE &&
              adx <= GRID_CELL_SIZE &&
              ady >= -GRID_CELL_SIZE &&
              ady <= GRID_CELL_SIZE &&
              adz >= -GRID_CELL_SIZE &&
              adz <= GRID_CELL_SIZE
            ) {
              const lcu = lcuArr[i];
              const ra = adx * adx + ady * ady + adz * adz;
              const bdx = px - bxArr[i];
              const bdy = py - byArr[i];
              const bdz = pz - bzArr[i];
              const rb = bdx * bdx + bdy * bdy + bdz * bdz;
              const mdx = px - mxArr[i];
              const mdy = py - myArr[i];
              const mdz = pz - mzArr[i];
              const rm = mdx * mdx + mdy * mdy + mdz * mdz;

              if (ra > 1e-4 && rb > 1e-4 && rm > 1e-4) {
                const fVal = ((1 / ra + 1 / rb + 1 / rm) / 3) * lcu;
                if (fVal <= 1e10) field += fVal;
              }

              // Exact findGradScan(p, 3) multiplied by lcu^2 (matching original Y.moveGrad)
              if (lcu >= 1e-30) {
                const sx = vxArr[i] / 3;
                const sy = vyArr[i] / 3;
                const sz = vzArr[i] / 3;
                let lx = x0;
                let ly = y0;
                let lz = z0;
                let lgx = 0;
                let lgy = 0;
                let lgz = 0;
                let zero = false;

                for (let s = 0; s <= 3; s += 1) {
                  const rx = px - lx;
                  const ry = py - ly;
                  const rz = pz - lz;
                  let o = rx * rx + ry * ry + rz * rz;
                  if (o < 1e-4) {
                    zero = true;
                    break;
                  }
                  o *= -0.5 * o;
                  lgx += rx / o;
                  lgy += ry / o;
                  lgz += rz / o;
                  lx += sx;
                  ly += sy;
                  lz += sz;
                }

                if (!zero) {
                  const scale = lcu * lcu * 0.25;
                  gx += lgx * scale;
                  gy += lgy * scale;
                  gz += lgz * scale;
                }
              }
            }
            i = next[i];
          }
        }
      }
    }

    out[0] = field;
    out[1] = gx;
    out[2] = gy;
    out[3] = gz;
  }
}

// ============================================================================
// 3. Hypha Mycelium Simulation (zero-alloc section structs + active skipping)
// ============================================================================

interface Section {
  id: number;
  fx: number;
  fy: number;
  fz: number;
  tx: number;
  ty: number;
  tz: number;
  gx: number;
  gy: number;
  gz: number;
  hasGrowth: boolean;
  dead: boolean;
  secondary: boolean;
  escapee: boolean;
  age: number;
  baseIdx: number;
  branchCount: number;
  subX: number[];
  subY: number[];
  subZ: number[];
  field: number;
  gradX: number;
  gradY: number;
  gradZ: number;
  density: number;
}

const MAX_ACTIVE_SECTIONS_CAP = 3200;

export class HyphaSimulation {
  private readonly baseBVH: FlatTriangleBVH;
  private readonly coBVH: FlatTriangleBVH;
  private readonly threshold: number;
  private readonly spores: number[][];
  private readonly grid = new SpatialFieldGrid();
  private readonly closestBuf = new Float32Array(3);
  private readonly fieldBuf = new Float64Array(4);

  // Precomputed interior growth-test grid (15 x 15 x 5) with O(1) column hit tracking
  private readonly testColumnId: Uint16Array;
  private readonly totalColumns: number;
  private readonly columnHit: Uint8Array;
  private hitColumns = 0;

  private readonly sections: Section[] = [];
  private readonly tipHead = new Int32Array(GRID_HASH_SIZE);
  private tipNext = new Int32Array(1024);
  private nextId = 200;
  private controls: HyphaControls;
  private sporeCursor = 0;
  private stepsSinceSpore = 0;
  private isosurfaceBuf = new Float32Array(4096);
  private testInputBuf: Float32Array;

  age = 0;
  stillGrowing = true;

  constructor(scaffold: HyphaScaffoldData, controls: HyphaControls) {
    this.controls = { ...controls };
    this.baseBVH = new FlatTriangleBVH(scaffold.basePositions, scaffold.baseIndices);
    this.coBVH = new FlatTriangleBVH(scaffold.coPositions, scaffold.coIndices);
    this.threshold = scaffold.threshold || 0.9;

    // Shuffle curated spore origins (matching Object(y.shuffle)(ka[chr]))
    this.spores = scaffold.spores.map((s) => [s[0], s[1], s[2]]);
    for (let i = this.spores.length - 1; i > 0; i -= 1) {
      const j = (Math.random() * (i + 1)) | 0;
      const tmp = this.spores[i];
      this.spores[i] = this.spores[j];
      this.spores[j] = tmp;
    }

    // Build 15x15x5 interior growth-test points once on setup
    const b = this.baseBVH;
    const stepX = (b.maxX - b.minX) / 15;
    const stepZ = (b.maxZ - b.minZ) / 15;
    const coords: number[] = [];
    const colIds: number[] = [];
    let colIdx = 0;

    if (stepX > 0 && stepZ > 0) {
      for (let x = b.minX + stepX; x < b.maxX; x += stepX) {
        for (let z = b.minZ + stepZ; z < b.maxZ; z += stepZ) {
          let added = 0;
          for (let d = 0; d < 5; d += 1) {
            const y = b.minY + ((b.maxY - b.minY) * (d + 1)) / 6;
            const inBase = this.baseBVH.raycastOddHits(x, y, z);
            const inCo = this.coBVH.raycastOddHits(x, y, z);
            if (inBase && !inCo) {
              coords.push(x, y, z);
              colIds.push(colIdx);
              added += 1;
            }
          }
          if (added > 0) colIdx += 1;
        }
      }
    }

    this.testColumnId = new Uint16Array(colIds);
    this.totalColumns = colIdx;
    this.columnHit = new Uint8Array(colIdx);
    this.testInputBuf = new Float32Array(coords);

    // Seed initial spore immediately so growth starts on step 1
    this.seedNextSpore();
  }

  get growthRatio(): number {
    if (this.totalColumns === 0) return 0;
    return this.hitColumns / this.totalColumns;
  }

  get sectionCount(): number {
    return this.sections.length;
  }

  updateControls(partial: Partial<HyphaControls>): void {
    Object.assign(this.controls, partial);
  }

  private randomGrowVec(): [number, number, number] {
    const r = 1 / 3;
    let x = r * Math.random();
    let y = r * Math.random();
    let z = r * Math.random();
    if (Math.random() < 0.5) x = -x;
    if (Math.random() < 0.5) y = -y;
    if (Math.random() < 0.5) z = -z;
    const len = Math.sqrt(x * x + y * y + z * z) || 1;
    return [x / len, y / len, z / len];
  }

  private createSection(
    fx: number,
    fy: number,
    fz: number,
    tx: number,
    ty: number,
    tz: number,
    gx: number,
    gy: number,
    gz: number,
    baseIdx: number,
    age: number,
    secondary: boolean,
  ): Section {
    return {
      id: this.nextId++,
      fx,
      fy,
      fz,
      tx,
      ty,
      tz,
      gx,
      gy,
      gz,
      hasGrowth: true,
      dead: false,
      secondary,
      escapee: Math.random() < this.controls.escapeProbability,
      age,
      baseIdx,
      branchCount: 0,
      subX: [],
      subY: [],
      subZ: [],
      field: 0,
      gradX: 0,
      gradY: 0,
      gradZ: 0,
      density: 0,
    };
  }

  private seedNextSpore(): boolean {
    if (this.sporeCursor >= this.spores.length) return false;
    const [sx, sy, sz] = this.spores[this.sporeCursor++];
    const [gx, gy, gz] = this.randomGrowVec();
    const sec = this.createSection(sx, sy, sz, sx + 1, sy + 1, sz + 1, gx, gy, gz, -1, 0, false);
    this.sections.push(sec);
    return true;
  }

  private addSubstrateGradient(
    bvh: FlatTriangleBVH,
    coeff: number,
    px: number,
    py: number,
    pz: number,
    escapee: boolean,
    out: Float64Array,
  ): void {
    const inside = bvh.raycastOddHits(px, py, pz);
    let a = this.controls.substrateStrength * coeff;
    let parity = inside ? 1 : 0;
    if (a < 0) {
      parity += 1;
      a = -a;
    }
    if ((parity & 1) === 1) return;

    const dSq = bvh.closestPoint(px, py, pz, this.closestBuf);
    if (((this.controls.substrateMode === 'band' && dSq > 100) || escapee) && coeff >= 0) {
      return;
    }
    const mult = Math.sqrt(dSq) * a;
    out[0] += (this.closestBuf[0] - px) * mult;
    out[1] += (this.closestBuf[1] - py) * mult;
    out[2] += (this.closestBuf[2] - pz) * mult;
  }

  private subVec = new Float64Array(3);

  step(): void {
    this.age += 1;
    if (!this.stillGrowing) return;

    // Step-paced multi-colony seeding (replaces original 1-2s setTimeout delays)
    this.stepsSinceSpore += 1;
    if (
      this.sporeCursor < this.spores.length &&
      this.sections.length < MAX_ACTIVE_SECTIONS_CAP &&
      this.stepsSinceSpore >= 4
    ) {
      this.stepsSinceSpore = 0;
      this.seedNextSpore();
    }

    const secs = this.sections;
    const count = secs.length;
    if (count === 0) return;

    const ctrl = this.controls;
    const cLen = ctrl.chargeUnitLength;

    // 1. Rebuild flat spatial hash grid with all segment charge elements
    //    AND a fast endpoint-density hash (matching original Density(to) within radius=16)
    const grid = this.grid;
    grid.reset();
    for (let i = 0; i < count; i += 1) {
      const s = secs[i];
      const subN = s.subX.length;
      if (subN === 0) {
        grid.insert(s.fx, s.fy, s.fz, s.tx, s.ty, s.tz, cLen, s.id);
      } else {
        let px = s.fx;
        let py = s.fy;
        let pz = s.fz;
        for (let k = 0; k < subN; k += 1) {
          const qx = s.subX[k];
          const qy = s.subY[k];
          const qz = s.subZ[k];
          grid.insert(px, py, pz, qx, qy, qz, cLen, s.id);
          px = qx;
          py = qy;
          pz = qz;
        }
        grid.insert(px, py, pz, s.tx, s.ty, s.tz, cLen, s.id);
      }
    }

    // Build tip-position hash for O(1)-amortized Density(to) (criticalDistance = neighbourhoodRadius^2)
    const critR = ctrl.neighbourhoodRadius;
    const critDistSq = critR * critR;
    const dCell = Math.max(1, critR);
    const dInv = 1 / dCell;
    const tipHead = this.tipHead;
    tipHead.fill(-1);
    if (this.tipNext.length < count) {
      let nc = this.tipNext.length;
      while (nc < count) nc *= 2;
      this.tipNext = new Int32Array(nc);
    }
    const tipNext = this.tipNext;
    for (let i = 0; i < count; i += 1) {
      const s = secs[i];
      const h = hashCell(
        Math.floor(s.tx * dInv),
        Math.floor(s.ty * dInv),
        Math.floor(s.tz * dInv),
      );
      tipNext[i] = tipHead[h];
      tipHead[h] = i;
    }

    // 2. Evaluate field & gradient ONLY for active/branch-eligible sections (huge speedup!)
    const fBuf = this.fieldBuf;
    const maxBranchAge = ctrl.maxBranchingAge;
    for (let i = 0; i < count; i += 1) {
      const s = secs[i];
      if (!s.hasGrowth && (s.dead || s.branchCount > 0 || s.age > maxBranchAge)) continue;
      grid.evalFieldAndGrad(s.tx, s.ty, s.tz, s.id, fBuf);
      s.field = fBuf[0];
      s.gradX = fBuf[1];
      s.gradY = fBuf[2];
      s.gradZ = fBuf[3];

      // Exact original Density(s.to): count of sections whose .to is within criticalDistance
      let dens = 0;
      const tcx = Math.floor(s.tx * dInv);
      const tcy = Math.floor(s.ty * dInv);
      const tcz = Math.floor(s.tz * dInv);
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            let j = tipHead[hashCell(tcx + dx, tcy + dy, tcz + dz)];
            while (j !== -1) {
              const sj = secs[j];
              const ddx = sj.tx - s.tx;
              const ddy = sj.ty - s.ty;
              const ddz = sj.tz - s.tz;
              if (ddx * ddx + ddy * ddy + ddz * ddz < critDistSq) dens += 1;
              j = tipNext[j];
            }
          }
        }
      }
      s.density = dens;
    }

    // 3. Proceed growth & branching
    const inertia = ctrl.tropismInertia;
    const oneMinusInertia = 1 - inertia;
    const autoImp = ctrl.autotropismImpact;
    const gravImp = ctrl.gravitropismImpact;
    const gravAngle = ctrl.gravitropismAngle;
    const randComp = ctrl.randomComponent;
    const growDens = ctrl.growingDensity;
    const branchDens = ctrl.branchingDensity;
    const maxGrowAge = ctrl.maxGrowingAge;
    const subVec = this.subVec;

    for (let i = 0; i < count; i += 1) {
      const s = secs[i];
      if (s.dead) continue;
      if (!s.hasGrowth && s.branchCount > 0) continue;

      if (s.hasGrowth && s.density <= growDens) {
        let tx = s.gradX * autoImp;
        let ty = s.gradY * autoImp;
        let tz = s.gradZ * autoImp;

        if (ctrl.gravitropismOn && gravImp !== 0 && s.baseIdx >= 0) {
          const base = secs[s.baseIdx];
          const dvx = s.tx - base.tx;
          const dvy = s.ty - base.ty;
          const dvz = s.tz - base.tz;
          const horiz = Math.sqrt(dvx * dvx + dvy * dvy);
          const angDeg = Math.atan2(-dvz, horiz) * (180 / Math.PI);
          const diff = Math.round(gravAngle - angDeg);
          const sign = diff > -5 && diff < 5 ? 0 : diff < 0 ? -1 : 1;
          tz += gravImp * sign;
        }

        subVec[0] = 0;
        subVec[1] = 0;
        subVec[2] = 0;
        this.addSubstrateGradient(this.baseBVH, 1, s.tx, s.ty, s.tz, s.escapee, subVec);
        this.addSubstrateGradient(this.coBVH, -1, s.tx, s.ty, s.tz, s.escapee, subVec);
        tx += subVec[0];
        ty += subVec[1];
        tz += subVec[2];

        const tLenSq = tx * tx + ty * ty + tz * tz;
        if (tLenSq > 0) {
          const invT = 1 / Math.sqrt(tLenSq);
          tx *= invT;
          ty *= invT;
          tz *= invT;

          if (s.subX.length < 2) {
            s.subX.push(s.tx);
            s.subY.push(s.ty);
            s.subZ.push(s.tz);
          }

          let ngx = inertia * s.gx + oneMinusInertia * tx;
          let ngy = inertia * s.gy + oneMinusInertia * ty;
          let ngz = inertia * s.gz + oneMinusInertia * tz;
          const ngLen = Math.sqrt(ngx * ngx + ngy * ngy + ngz * ngz);
          if (ngLen > 1e-12) {
            s.gx = ngx / ngLen;
            s.gy = ngy / ngLen;
            s.gz = ngz / ngLen;
          }
        }

        s.tx += s.gx;
        s.ty += s.gy;
        s.tz += s.gz;

        if (s.age > maxGrowAge) {
          s.hasGrowth = false;
        }
      }

      // Branching check
      if (
        s.branchCount === 0 &&
        s.age <= maxBranchAge &&
        s.density < branchDens &&
        secs.length < MAX_ACTIVE_SECTIONS_CAP &&
        Math.random() < randComp
      ) {
        if (s.hasGrowth) {
          const b0 = this.createSection(s.tx, s.ty, s.tz, s.tx, s.ty, s.tz, s.gx, s.gy, s.gz, i, s.age, false);
          const [bgx, bgy, bgz] = this.randomGrowVec();
          const b1 = this.createSection(s.tx, s.ty, s.tz, s.tx, s.ty, s.tz, bgx, bgy, bgz, i, 0, false);
          secs.push(b0, b1);
          s.branchCount = 2;
          s.hasGrowth = false;
        } else {
          const [bgx, bgy, bgz] = this.randomGrowVec();
          const b1 = this.createSection(s.tx, s.ty, s.tz, s.tx + bgx, s.ty + bgy, s.tz + bgz, bgx, bgy, bgz, i, 0, true);
          secs.push(b1);
          s.branchCount = 1;
        }
      }

      s.age += 1;
    }
  }

  /**
   * Returns packed line-segment Float32Array [x0,y0,z0,x1,y1,z1,...] for wireframe rendering.
   */
  exportSectionsBuffer(): Float32Array {
    const secs = this.sections;
    const out = new Float32Array(secs.length * 6);
    for (let i = 0; i < secs.length; i += 1) {
      const s = secs[i];
      const o = i * 6;
      out[o] = s.fx;
      out[o + 1] = s.fy;
      out[o + 2] = s.fz;
      out[o + 3] = s.tx;
      out[o + 4] = s.ty;
      out[o + 5] = s.tz;
    }
    return out;
  }

  /**
   * Evaluates Rust/WASM marching-cubes isosurface on current mycelium sections,
   * tracks growth completion via O(1) column hit flags, and optionally applies
   * 2-pass TypedArray Loop subdivision when growth completes.
   */
  computeIsosurface(wasm: WasmIsoExports, includeSections = false): HyphaMeshResult | null {
    const secs = this.sections;
    if (secs.length === 0) return null;

    // Sample points along each section every 3 units into reusable Float32Array
    let needed = 0;
    for (let i = 0; i < secs.length; i += 1) {
      const s = secs[i];
      const len = Math.sqrt(
        (s.tx - s.fx) * (s.tx - s.fx) +
          (s.ty - s.fy) * (s.ty - s.fy) +
          (s.tz - s.fz) * (s.tz - s.fz),
      );
      needed += (Math.floor(Math.max(0, len - 1e-6) / 3) + 1) * 4;
    }
    if (needed === 0) return null;
    if (this.isosurfaceBuf.length < needed) {
      let nextLen = this.isosurfaceBuf.length;
      while (nextLen < needed) nextLen *= 2;
      this.isosurfaceBuf = new Float32Array(nextLen);
    }

    let wIdx = 0;
    const buf = this.isosurfaceBuf;
    for (let i = 0; i < secs.length; i += 1) {
      const s = secs[i];
      const dx = s.tx - s.fx;
      const dy = s.ty - s.fy;
      const dz = s.tz - s.fz;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len < 1e-6) {
        buf[wIdx++] = s.fx;
        buf[wIdx++] = s.fy;
        buf[wIdx++] = s.fz;
        buf[wIdx++] = s.age;
        continue;
      }
      const ux = dx / len;
      const uy = dy / len;
      const uz = dz / len;
      for (let l = 0; l < len; l += 3) {
        buf[wIdx++] = s.fx + ux * l;
        buf[wIdx++] = s.fy + uy * l;
        buf[wIdx++] = s.fz + uz * l;
        buf[wIdx++] = s.age;
      }
    }

    const sectionsView = buf.subarray(0, wIdx);
    const ctrl = this.controls;
    const pad = 3 * ctrl.isosurfaceRadiusMax;
    const b = this.baseBVH;

    // Copy inputs into WASM linear memory
    const secPtr = wasm.__wbindgen_malloc(sectionsView.length * 4);
    new Float32Array(wasm.memory.buffer).set(sectionsView, secPtr >> 2);

    const testPtr = wasm.__wbindgen_malloc(this.testInputBuf.length * 4);
    new Float32Array(wasm.memory.buffer).set(this.testInputBuf, testPtr >> 2);

    const isoPtr = wasm.calculate_isosurface(
      36,
      b.minX - pad,
      b.minY - pad,
      b.minZ - pad,
      b.maxX + pad,
      b.maxY + pad,
      b.maxZ + pad,
      ctrl.isosurfaceRadiusMin,
      ctrl.isosurfaceRadiusMax,
      ctrl.isosurfaceExpansionAge,
      ctrl.isosurfaceNeighbourhood,
      secPtr,
      sectionsView.length,
      testPtr,
      this.testInputBuf.length,
    );

    const vPtr = wasm.isosurface_vertices_ptr(isoPtr);
    const vLen = wasm.isosurface_vertices_length(isoPtr) >>> 0;
    const fPtr = wasm.isosurface_faces_ptr(isoPtr);
    const fLen = wasm.isosurface_faces_length(isoPtr) >>> 0;
    const nPtr = wasm.isosurface_vertex_normals_ptr(isoPtr);
    const nLen = wasm.isosurface_vertex_normals_length(isoPtr) >>> 0;
    const hPtr = wasm.isosurface_growth_test_hits_ptr(isoPtr);
    const hLen = wasm.isosurface_growth_test_hits_length(isoPtr) >>> 0;

    // Copy outputs out before freeing WASM struct
    const vertices = new Float32Array(vLen);
    vertices.set(new Float32Array(wasm.memory.buffer, vPtr, vLen));
    const faces = new Uint32Array(fLen);
    faces.set(new Uint32Array(wasm.memory.buffer, fPtr, fLen));
    const normals = new Float32Array(nLen);
    normals.set(new Float32Array(wasm.memory.buffer, nPtr, nLen));

    const hitsView = new Uint32Array(wasm.memory.buffer, hPtr, hLen);
    for (let i = 0; i < hitsView.length; i += 1) {
      const col = this.testColumnId[hitsView[i]];
      if (col !== undefined && this.columnHit[col] === 0) {
        this.columnHit[col] = 1;
        this.hitColumns += 1;
      }
    }

    wasm.__wbg_isosurface_free(isoPtr);

    const ratio = this.growthRatio;
    const done =
      ratio > this.threshold ||
      (ctrl.maxTotalGrowingAge > 0 && this.age >= ctrl.maxTotalGrowingAge);

    if (done && vertices.length > 0 && faces.length > 0) {
      this.stillGrowing = false;
      const sub = smoothMeshTaubin(vertices, faces, 3);
      const ns = ctrl.displacementNoiseScale;
      const dir = ctrl.displacementDirection;
      const bm = ctrl.baseMesoScale;
      const dispLo = new Float32Array(sub.vertices.length);
      const dispHi = new Float32Array(sub.vertices.length);
      bakeBloomDisplacement(
        sub.vertices,
        sub.normals,
        ns[0], ns[1], ns[2],
        dir[0], dir[1], dir[2],
        bm[0] - 35, bm[1] - 35, bm[2] - 35,
        10,
        0.1,
        dispLo,
      );
      bakeBloomDisplacement(
        sub.vertices,
        sub.normals,
        ns[0], ns[1], ns[2],
        dir[0], dir[1], dir[2],
        bm[0] + 35, bm[1] + 35, bm[2] + 35,
        10,
        0.3,
        dispHi,
      );
      return {
        vertices: sub.vertices,
        faces: sub.faces,
        normals: sub.normals,
        dispLo,
        dispHi,
        age: this.age,
        stillGrowing: false,
        subdivided: true,
        sections: includeSections ? this.exportSectionsBuffer() : undefined,
        growthRatio: ratio,
      };
    }

    const ns = ctrl.displacementNoiseScale;
    const dir = ctrl.displacementDirection;
    const bm = ctrl.baseMesoScale;
    const dispLo = new Float32Array(vertices.length);
    if (vertices.length > 0) {
      bakeBloomDisplacement(
        vertices,
        normals,
        ns[0], ns[1], ns[2],
        dir[0], dir[1], dir[2],
        bm[0], bm[1], bm[2],
        10,
        0.2,
        dispLo,
      );
    }

    return {
      vertices,
      faces,
      normals,
      dispLo,
      dispHi: dispLo,
      age: this.age,
      stillGrowing: true,
      subdivided: false,
      sections: includeSections ? this.exportSectionsBuffer() : undefined,
      growthRatio: ratio,
    };
  }
}

// ============================================================================
// 4. Zero-Allocation TypedArray 2-Pass Loop Subdivision + Smooth Normals
// ============================================================================

function hashQuantizedVertex(x: number, y: number, z: number): string {
  // Exact 1e4 quantization matching original Lf() mergeVertices
  return `${Math.round(x * 1e4)}_${Math.round(y * 1e4)}_${Math.round(z * 1e4)}`;
}

function edgeKey(a: number, b: number): bigint {
  return a < b ? (BigInt(a) << 32n) | BigInt(b) : (BigInt(b) << 32n) | BigInt(a);
}

function computeSmoothNormals(vertices: Float32Array, faces: Uint32Array): Float32Array {
  const normals = new Float32Array(vertices.length);
  const fCount = faces.length;

  for (let i = 0; i < fCount; i += 3) {
    const a = faces[i] * 3;
    const b = faces[i + 1] * 3;
    const c = faces[i + 2] * 3;

    const e1x = vertices[b] - vertices[a];
    const e1y = vertices[b + 1] - vertices[a + 1];
    const e1z = vertices[b + 2] - vertices[a + 2];
    const e2x = vertices[c] - vertices[a];
    const e2y = vertices[c + 1] - vertices[a + 1];
    const e2z = vertices[c + 2] - vertices[a + 2];

    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;

    normals[a] += nx;
    normals[a + 1] += ny;
    normals[a + 2] += nz;
    normals[b] += nx;
    normals[b + 1] += ny;
    normals[b + 2] += nz;
    normals[c] += nx;
    normals[c + 1] += ny;
    normals[c + 2] += nz;
  }

  for (let i = 0; i < normals.length; i += 3) {
    const nx = normals[i];
    const ny = normals[i + 1];
    const nz = normals[i + 2];
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (len > 1e-12) {
      const inv = 1 / len;
      normals[i] = nx * inv;
      normals[i + 1] = ny * inv;
      normals[i + 2] = nz * inv;
    }
  }
  return normals;
}

function weldMesh(
  rawVerts: Float32Array,
  rawFaces: Uint32Array,
): { vertices: Float32Array; faces: Uint32Array } {
  const vCount = (rawVerts.length / 3) | 0;
  const remap = new Uint32Array(vCount);
  const map = new Map<string, number>();
  const uniqueVerts: number[] = [];
  let nextIdx = 0;

  for (let i = 0; i < vCount; i += 1) {
    const x = rawVerts[i * 3];
    const y = rawVerts[i * 3 + 1];
    const z = rawVerts[i * 3 + 2];
    const key = hashQuantizedVertex(x, y, z);
    let idx = map.get(key);
    if (idx === undefined) {
      idx = nextIdx++;
      map.set(key, idx);
      uniqueVerts.push(x, y, z);
    }
    remap[i] = idx;
  }

  const outFaces: number[] = [];
  for (let i = 0; i < rawFaces.length; i += 3) {
    const a = remap[rawFaces[i]];
    const b = remap[rawFaces[i + 1]];
    const c = remap[rawFaces[i + 2]];
    if (a !== b && b !== c && c !== a) {
      outFaces.push(a, b, c);
    }
  }

  return {
    vertices: new Float32Array(uniqueVerts),
    faces: new Uint32Array(outFaces),
  };
}

function loopPass(
  verts: Float32Array,
  faces: Uint32Array,
): { vertices: Float32Array; faces: Uint32Array } {
  const vCount = (verts.length / 3) | 0;
  const fCount = (faces.length / 3) | 0;

  // Compact edge table with packed BigInt keys
  const edgeMap = new Map<bigint, number>();
  const edgeA: number[] = [];
  const edgeB: number[] = [];
  const edgeOpp0: number[] = [];
  const edgeOpp1: number[] = [];
  const edgeFaceCount: number[] = [];

  // Accumulate valence & neighbor coordinate sums directly (zero per-vertex array allocs!)
  const valence = new Uint16Array(vCount);
  const nbrSum = new Float32Array(vCount * 3);

  const registerEdge = (u: number, v: number, opp: number): number => {
    const key = edgeKey(u, v);
    let eIdx = edgeMap.get(key);
    if (eIdx === undefined) {
      eIdx = edgeA.length;
      edgeMap.set(key, eIdx);
      edgeA.push(u);
      edgeB.push(v);
      edgeOpp0.push(opp);
      edgeOpp1.push(-1);
      edgeFaceCount.push(1);

      valence[u] += 1;
      valence[v] += 1;
      nbrSum[u * 3] += verts[v * 3];
      nbrSum[u * 3 + 1] += verts[v * 3 + 1];
      nbrSum[u * 3 + 2] += verts[v * 3 + 2];
      nbrSum[v * 3] += verts[u * 3];
      nbrSum[v * 3 + 1] += verts[u * 3 + 1];
      nbrSum[v * 3 + 2] += verts[u * 3 + 2];
    } else {
      const fc = edgeFaceCount[eIdx];
      if (fc === 1) edgeOpp1[eIdx] = opp;
      edgeFaceCount[eIdx] = fc + 1;
    }
    return eIdx;
  };

  const faceE0 = new Uint32Array(fCount);
  const faceE1 = new Uint32Array(fCount);
  const faceE2 = new Uint32Array(fCount);

  for (let f = 0; f < fCount; f += 1) {
    const f3 = f * 3;
    const a = faces[f3];
    const b = faces[f3 + 1];
    const c = faces[f3 + 2];
    faceE0[f] = registerEdge(a, b, c);
    faceE1[f] = registerEdge(b, c, a);
    faceE2[f] = registerEdge(c, a, b);
  }

  const eCount = edgeA.length;
  const newVerts = new Float32Array((vCount + eCount) * 3);

  // 1. Update original vertices via exact Loop weights
  for (let v = 0; v < vCount; v += 1) {
    const n = valence[v];
    const v3 = v * 3;
    let selfW = 1;
    let nbrW = 0;
    if (n === 2) {
      selfW = 0.75;
      nbrW = 0.125;
    } else if (n === 3) {
      nbrW = 3 / 16;
      selfW = 1 - n * nbrW;
    } else if (n > 3) {
      nbrW = 3 / (8 * n);
      selfW = 1 - n * nbrW;
    }
    newVerts[v3] = verts[v3] * selfW + nbrSum[v3] * nbrW;
    newVerts[v3 + 1] = verts[v3 + 1] * selfW + nbrSum[v3 + 1] * nbrW;
    newVerts[v3 + 2] = verts[v3 + 2] * selfW + nbrSum[v3 + 2] * nbrW;
  }

  // 2. Compute new edge midpoint vertices
  for (let e = 0; e < eCount; e += 1) {
    const a3 = edgeA[e] * 3;
    const b3 = edgeB[e] * 3;
    const out3 = (vCount + e) * 3;
    if (edgeFaceCount[e] === 2) {
      const o0 = edgeOpp0[e] * 3;
      const o1 = edgeOpp1[e] * 3;
      newVerts[out3] = (verts[a3] + verts[b3]) * 0.375 + (verts[o0] + verts[o1]) * 0.125;
      newVerts[out3 + 1] =
        (verts[a3 + 1] + verts[b3 + 1]) * 0.375 + (verts[o0 + 1] + verts[o1 + 1]) * 0.125;
      newVerts[out3 + 2] =
        (verts[a3 + 2] + verts[b3 + 2]) * 0.375 + (verts[o0 + 2] + verts[o1 + 2]) * 0.125;
    } else {
      newVerts[out3] = (verts[a3] + verts[b3]) * 0.5;
      newVerts[out3 + 1] = (verts[a3 + 1] + verts[b3 + 1]) * 0.5;
      newVerts[out3 + 2] = (verts[a3 + 2] + verts[b3 + 2]) * 0.5;
    }
  }

  // 3. Emit 4 child triangles per face
  const newFaces = new Uint32Array(fCount * 12);
  for (let f = 0; f < fCount; f += 1) {
    const f3 = f * 3;
    const a = faces[f3];
    const b = faces[f3 + 1];
    const c = faces[f3 + 2];
    const e0 = vCount + faceE0[f];
    const e1 = vCount + faceE1[f];
    const e2 = vCount + faceE2[f];
    const o = f * 12;

    newFaces[o] = e0;
    newFaces[o + 1] = e1;
    newFaces[o + 2] = e2;
    newFaces[o + 3] = a;
    newFaces[o + 4] = e0;
    newFaces[o + 5] = e2;
    newFaces[o + 6] = b;
    newFaces[o + 7] = e1;
    newFaces[o + 8] = e0;
    newFaces[o + 9] = c;
    newFaces[o + 10] = e2;
    newFaces[o + 11] = e1;
  }

  return { vertices: newVerts, faces: newFaces };
}

/**
 * Exact 2-pass Loop subdivision operating purely on flat TypedArrays with
 * vertex welding and area-weighted smooth vertex normals.
 */
export function subdivideLoopTyped(
  rawVertices: Float32Array,
  rawFaces: Uint32Array,
  iterations = 2,
): { vertices: Float32Array; faces: Uint32Array; normals: Float32Array } {
  let mesh = weldMesh(rawVertices, rawFaces);
  for (let i = 0; i < iterations; i += 1) {
    mesh = loopPass(mesh.vertices, mesh.faces);
  }
  const normals = computeSmoothNormals(mesh.vertices, mesh.faces);
  return { vertices: mesh.vertices, faces: mesh.faces, normals };
}

/**
 * Volume-preserving Taubin smoothing (lambda/mu Laplacian pairs) with zero
 * triangle expansion and zero HashMap/BigInt allocations.
 */
export function smoothMeshTaubin(
  rawVertices: Float32Array,
  rawFaces: Uint32Array,
  pairs = 3,
  lambda = 0.5,
  mu = -0.53,
): { vertices: Float32Array; faces: Uint32Array; normals: Float32Array } {
  const { vertices, faces } = weldMesh(rawVertices, rawFaces);
  const vCount = (vertices.length / 3) | 0;
  const fCount = faces.length;
  const sum = new Float32Array(vertices.length);
  const deg = new Uint16Array(vCount);

  const laplacianPass = (factor: number): void => {
    sum.fill(0);
    deg.fill(0);
    for (let i = 0; i < fCount; i += 3) {
      const ia = faces[i];
      const ib = faces[i + 1];
      const ic = faces[i + 2];
      const a = ia * 3;
      const b = ib * 3;
      const c = ic * 3;

      const ax = vertices[a];
      const ay = vertices[a + 1];
      const az = vertices[a + 2];
      const bx = vertices[b];
      const by = vertices[b + 1];
      const bz = vertices[b + 2];
      const cx = vertices[c];
      const cy = vertices[c + 1];
      const cz = vertices[c + 2];

      sum[a] += bx + cx;
      sum[a + 1] += by + cy;
      sum[a + 2] += bz + cz;
      deg[ia] += 2;

      sum[b] += ax + cx;
      sum[b + 1] += ay + cy;
      sum[b + 2] += az + cz;
      deg[ib] += 2;

      sum[c] += ax + bx;
      sum[c + 1] += ay + by;
      sum[c + 2] += az + bz;
      deg[ic] += 2;
    }

    for (let v = 0; v < vCount; v += 1) {
      const d = deg[v];
      if (d === 0) continue;
      const inv = 1 / d;
      const o = v * 3;
      vertices[o] += factor * (sum[o] * inv - vertices[o]);
      vertices[o + 1] += factor * (sum[o + 1] * inv - vertices[o + 1]);
      vertices[o + 2] += factor * (sum[o + 2] * inv - vertices[o + 2]);
    }
  };

  for (let p = 0; p < pairs; p += 1) {
    laplacianPass(lambda);
    laplacianPass(mu);
  }

  const normals = computeSmoothNormals(vertices, faces);
  return { vertices, faces, normals };
}

/**
 * Exact quartic ease-in-out Ya(t) from original Hypha bloom shader.
 */
export function hyphaBloomEase(t: number): number {
  if (t < 0.5) return 8 * t * t * t * t;
  const u = t - 1;
  return 1 - 8 * u * u * u * u;
}

// ============================================================================
// 5. Exact CPU Port of Ashima 3D Simplex Noise + 10-Step Bloom Displacement
// ============================================================================

const INV_289 = 1.0 / 289.0;
const SNOISE_C1 = 1.0 / 6.0;
const SNOISE_C2 = 1.0 / 3.0;
const SNOISE_N = 1.0 / 7.0;
const SNOISE_NS_X = 2.0 * SNOISE_N;
const SNOISE_NS_Y = 0.5 * SNOISE_N - 1.0;

function mod289(x: number): number {
  return x - Math.floor(x * INV_289) * 289.0;
}

function permute289(x: number): number {
  return mod289((x * 34.0 + 1.0) * x);
}

/**
 * Zero-allocation exact port of Ashima Arts 3D Simplex Noise (snoise).
 */
export function snoise3(vx: number, vy: number, vz: number): number {
  const s = (vx + vy + vz) * SNOISE_C2;
  const i0x = Math.floor(vx + s);
  const i0y = Math.floor(vy + s);
  const i0z = Math.floor(vz + s);
  const t = (i0x + i0y + i0z) * SNOISE_C1;

  const x0x = vx - i0x + t;
  const x0y = vy - i0y + t;
  const x0z = vz - i0z + t;

  // step(x0.yzx, x0.xyz)
  const gx = x0x >= x0y ? 1.0 : 0.0;
  const gy = x0y >= x0z ? 1.0 : 0.0;
  const gz = x0z >= x0x ? 1.0 : 0.0;
  const lx = 1.0 - gx;
  const ly = 1.0 - gy;
  const lz = 1.0 - gz;

  // i1 = min(g.xyz, l.zxy), i2 = max(g.xyz, l.zxy)
  const i1x = gx < lz ? gx : lz;
  const i1y = gy < lx ? gy : lx;
  const i1z = gz < ly ? gz : ly;
  const i2x = gx > lz ? gx : lz;
  const i2y = gy > lx ? gy : lx;
  const i2z = gz > ly ? gz : ly;

  const x1x = x0x - i1x + SNOISE_C1;
  const x1y = x0y - i1y + SNOISE_C1;
  const x1z = x0z - i1z + SNOISE_C1;
  const x2x = x0x - i2x + SNOISE_C2;
  const x2y = x0y - i2y + SNOISE_C2;
  const x2z = x0z - i2z + SNOISE_C2;
  const x3x = x0x - 0.5;
  const x3y = x0y - 0.5;
  const x3z = x0z - 0.5;

  const ix = mod289(i0x);
  const iy = mod289(i0y);
  const iz = mod289(i0z);

  const pz0 = permute289(iz);
  const pz1 = permute289(iz + i1z);
  const pz2 = permute289(iz + i2z);
  const pz3 = permute289(iz + 1.0);

  const py0 = permute289(pz0 + iy);
  const py1 = permute289(pz1 + iy + i1y);
  const py2 = permute289(pz2 + iy + i2y);
  const py3 = permute289(pz3 + iy + 1.0);

  const p0 = permute289(py0 + ix);
  const p1 = permute289(py1 + ix + i1x);
  const p2 = permute289(py2 + ix + i2x);
  const p3 = permute289(py3 + ix + 1.0);

  const j0 = p0 % 49;
  const j1 = p1 % 49;
  const j2 = p2 % 49;
  const j3 = p3 % 49;

  const x_0 = Math.floor(j0 / 7);
  const x_1 = Math.floor(j1 / 7);
  const x_2 = Math.floor(j2 / 7);
  const x_3 = Math.floor(j3 / 7);

  const y_0 = j0 - 7 * x_0;
  const y_1 = j1 - 7 * x_1;
  const y_2 = j2 - 7 * x_2;
  const y_3 = j3 - 7 * x_3;

  const gx0 = x_0 * SNOISE_NS_X + SNOISE_NS_Y;
  const gx1 = x_1 * SNOISE_NS_X + SNOISE_NS_Y;
  const gx2 = x_2 * SNOISE_NS_X + SNOISE_NS_Y;
  const gx3 = x_3 * SNOISE_NS_X + SNOISE_NS_Y;

  const gy0 = y_0 * SNOISE_NS_X + SNOISE_NS_Y;
  const gy1 = y_1 * SNOISE_NS_X + SNOISE_NS_Y;
  const gy2 = y_2 * SNOISE_NS_X + SNOISE_NS_Y;
  const gy3 = y_3 * SNOISE_NS_X + SNOISE_NS_Y;

  const h0 = 1.0 - Math.abs(gx0) - Math.abs(gy0);
  const h1 = 1.0 - Math.abs(gx1) - Math.abs(gy1);
  const h2 = 1.0 - Math.abs(gx2) - Math.abs(gy2);
  const h3 = 1.0 - Math.abs(gx3) - Math.abs(gy3);

  const sh0 = h0 <= 0.0 ? -1.0 : 0.0;
  const sh1 = h1 <= 0.0 ? -1.0 : 0.0;
  const sh2 = h2 <= 0.0 ? -1.0 : 0.0;
  const sh3 = h3 <= 0.0 ? -1.0 : 0.0;

  let p0x = gx0 + (Math.floor(gx0) * 2.0 + 1.0) * sh0;
  let p0y = gy0 + (Math.floor(gy0) * 2.0 + 1.0) * sh0;
  let p0z = h0;
  let p1x = gx1 + (Math.floor(gx1) * 2.0 + 1.0) * sh1;
  let p1y = gy1 + (Math.floor(gy1) * 2.0 + 1.0) * sh1;
  let p1z = h1;
  let p2x = gx2 + (Math.floor(gx2) * 2.0 + 1.0) * sh2;
  let p2y = gy2 + (Math.floor(gy2) * 2.0 + 1.0) * sh2;
  let p2z = h2;
  let p3x = gx3 + (Math.floor(gx3) * 2.0 + 1.0) * sh3;
  let p3y = gy3 + (Math.floor(gy3) * 2.0 + 1.0) * sh3;
  let p3z = h3;

  const nrm0 = 1.79284291400159 - 0.85373472095314 * (p0x * p0x + p0y * p0y + p0z * p0z);
  const nrm1 = 1.79284291400159 - 0.85373472095314 * (p1x * p1x + p1y * p1y + p1z * p1z);
  const nrm2 = 1.79284291400159 - 0.85373472095314 * (p2x * p2x + p2y * p2y + p2z * p2z);
  const nrm3 = 1.79284291400159 - 0.85373472095314 * (p3x * p3x + p3y * p3y + p3z * p3z);

  p0x *= nrm0; p0y *= nrm0; p0z *= nrm0;
  p1x *= nrm1; p1y *= nrm1; p1z *= nrm1;
  p2x *= nrm2; p2y *= nrm2; p2z *= nrm2;
  p3x *= nrm3; p3y *= nrm3; p3z *= nrm3;

  let m0 = 0.6 - (x0x * x0x + x0y * x0y + x0z * x0z);
  let m1 = 0.6 - (x1x * x1x + x1y * x1y + x1z * x1z);
  let m2 = 0.6 - (x2x * x2x + x2y * x2y + x2z * x2z);
  let m3 = 0.6 - (x3x * x3x + x3y * x3y + x3z * x3z);

  m0 = m0 > 0.0 ? m0 * m0 : 0.0; m0 *= m0;
  m1 = m1 > 0.0 ? m1 * m1 : 0.0; m1 *= m1;
  m2 = m2 > 0.0 ? m2 * m2 : 0.0; m2 *= m2;
  m3 = m3 > 0.0 ? m3 * m3 : 0.0; m3 *= m3;

  const d0 = p0x * x0x + p0y * x0y + p0z * x0z;
  const d1 = p1x * x1x + p1y * x1y + p1z * x1z;
  const d2 = p2x * x2x + p2y * x2y + p2z * x2z;
  const d3 = p3x * x3x + p3y * x3y + p3z * x3z;

  return 42.0 * (m0 * d0 + m1 * d1 + m2 * d2 + m3 * d3);
}

/**
 * Zero-allocation CPU bake of the exact 10-step bloom displacement field
 * previously executed per-vertex on every frame in the WebGL vertex shader.
 */
export function bakeBloomDisplacement(
  vertices: Float32Array,
  normals: Float32Array,
  nsX: number,
  nsY: number,
  nsZ: number,
  dirX: number,
  dirY: number,
  dirZ: number,
  mesoX: number,
  mesoY: number,
  mesoZ: number,
  amplitude: number,
  delta: number,
  out: Float32Array,
): void {
  const freqX = nsX !== 0 ? 1.0 / nsX : 0.0;
  const freqY = nsY !== 0 ? 1.0 / nsY : 0.0;
  const freqZ = nsZ !== 0 ? 1.0 / nsZ : 0.0;
  const invMesoX = mesoX !== 0 ? 1.0 / mesoX : 0.0;
  const invMesoY = mesoY !== 0 ? 1.0 / mesoY : 0.0;
  const invMesoZ = mesoZ !== 0 ? 1.0 / mesoZ : 0.0;
  const stepscale = amplitude * 0.1;
  const len = vertices.length;

  for (let i = 0; i < len; i += 3) {
    const px = vertices[i];
    const py = vertices[i + 1];
    const pz = vertices[i + 2];

    let onx = normals[i];
    let ony = normals[i + 1];
    let onz = normals[i + 2];
    const nLen = Math.sqrt(onx * onx + ony * ony + onz * onz);
    if (nLen > 1e-5) {
      const invN = 1.0 / nLen;
      onx *= invN;
      ony *= invN;
      onz *= invN;
    } else {
      onx = 0.0;
      ony = 0.0;
      onz = 1.0;
    }

    // buildLocalFrame(n + displacementDirection, u, v)
    const fx = onx + dirX;
    const fy = ony + dirY;
    const fz = onz + dirZ;
    const ax = Math.abs(fx);
    const ay = Math.abs(fy);
    const az = Math.abs(fz);

    let ux: number;
    let uy: number;
    let uz: number;
    if (az >= ax && ax >= ay) {
      ux = -fz; uy = 0.0; uz = fx;
    } else if (az >= ay && ay >= ax) {
      ux = 0.0; uy = -fz; uz = fy;
    } else if (ay >= az && az >= ax) {
      ux = 0.0; uy = fz; uz = -fy;
    } else if (ay >= ax && ax >= az) {
      ux = -fy; uy = fx; uz = 0.0;
    } else if (ax >= ay && ay >= az) {
      ux = fy; uy = -fx; uz = 0.0;
    } else {
      ux = fz; uy = 0.0; uz = -fx;
    }

    let vx = fy * uz - fz * uy;
    let vy = fz * ux - fx * uz;
    let vz = fx * uy - fy * ux;

    const uLen = Math.sqrt(ux * ux + uy * uy + uz * uz);
    if (uLen > 1e-12) {
      const invU = 1.0 / uLen;
      ux *= invU; uy *= invU; uz *= invU;
    }
    const vLen0 = Math.sqrt(vx * vx + vy * vy + vz * vz);
    if (vLen0 > 1e-12) {
      const invV = 1.0 / vLen0;
      vx *= invV; vy *= invV; vz *= invV;
    }

    const plocX = px * freqX;
    const plocY = py * freqY;
    const plocZ = pz * freqZ;
    const np = Math.abs(snoise3(plocX, plocY, plocZ));
    const nv = Math.abs(snoise3(plocX + vx * delta, plocY + vy * delta, plocZ + vz * delta));
    const vdeltStep = (nv - np) * delta * stepscale;
    const npStep = np * stepscale;

    let bx = 0.0;
    let by = 0.0;
    let bz = 0.0;
    for (let k = 0; k < 10; k += 1) {
      const sx = uy * vz - uz * vy;
      const sy = uz * vx - ux * vz;
      const sz = ux * vy - uy * vx;

      vx += sx * vdeltStep;
      vy += sy * vdeltStep;
      vz += sz * vdeltStep;
      const vLen = Math.sqrt(vx * vx + vy * vy + vz * vz);
      if (vLen > 1e-12) {
        const invV = 1.0 / vLen;
        vx *= invV; vy *= invV; vz *= invV;
      }

      bx += sx * npStep;
      by += sy * npStep;
      bz += sz * npStep;
    }

    const weight = Math.tanh(snoise3(px * invMesoX, py * invMesoY, pz * invMesoZ) * 7.0) * 0.5 + 0.5;
    out[i] = bx * weight;
    out[i + 1] = by * weight;
    out[i + 2] = bz * weight;
  }
}
