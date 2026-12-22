export type GoertekWeightKey = 'light' | 'regular' | 'bold';
export type GoertekWaveStyle = 'soft' | 'hard';

export interface GoertekGlyph {
  d: string;
  w: number;
}

export interface GoertekGlyphSet {
  meta: { capHeight: number; baselineY: number };
  weights: Record<GoertekWeightKey, Record<string, GoertekGlyph>>;
  hard: Record<GoertekWeightKey, Record<string, GoertekGlyph>>;
  soft: Record<GoertekWeightKey, Record<string, GoertekGlyph>>;
}

export interface GoertekAlignedSubpath {
  a: Float32Array;
  b: Float32Array;
}

export interface GoertekMorphPair {
  baseD: string;
  altD: string;
  subpaths: GoertekAlignedSubpath[];
}

export type GoertekMorphTable = Record<
  GoertekWeightKey,
  Record<GoertekWaveStyle, Record<string, GoertekMorphPair>>
>;

type Point = [number, number];

const TOKEN_RE = /[A-Za-z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g;
const FALLBACK_SAMPLES = 144;
const WEIGHT_KEYS: readonly GoertekWeightKey[] = ['light', 'regular', 'bold'];
const WAVE_STYLES: readonly GoertekWaveStyle[] = ['soft', 'hard'];

function arcToPoints(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  phiDeg: number,
  fa: number,
  fs: number,
  x2: number,
  y2: number,
  steps = 16,
): Point[] {
  if (
    rxIn === 0 ||
    ryIn === 0 ||
    (Math.abs(x1 - x2) < 1e-6 && Math.abs(y1 - y2) < 1e-6)
  ) {
    return [[x2, y2]];
  }

  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  const phi = (phiDeg * Math.PI) / 180;
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);

  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosP * dx2 + sinP * dy2;
  const y1p = -sinP * dx2 + cosP * dy2;

  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lam > 1) {
    const s = Math.sqrt(lam);
    rx *= s;
    ry *= s;
  }

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x1p2 = x1p * x1p;
  const y1p2 = y1p * y1p;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2);
  const den = rx2 * y1p2 + ry2 * x1p2;
  let coef = den > 1e-12 ? Math.sqrt(num / den) : 0;
  if (fa === fs) coef = -coef;

  const cxp = coef * ((rx * y1p) / ry);
  const cyp = coef * ((-ry * x1p) / rx);
  const cx = cosP * cxp - sinP * cyp + (x1 + x2) / 2;
  const cy = sinP * cxp + cosP * cyp + (y1 + y2) / 2;

  const angle = (ux: number, uy: number, vx: number, vy: number): number => {
    const dot = ux * vx + uy * vy;
    const norm = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    const c = norm > 1e-12 ? Math.max(-1, Math.min(1, dot / norm)) : 1;
    const a = Math.acos(c);
    return ux * vy - uy * vx < 0 ? -a : a;
  };

  const t1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dt = angle(
    (x1p - cxp) / rx,
    (y1p - cyp) / ry,
    (-x1p - cxp) / rx,
    (-y1p - cyp) / ry,
  );
  if (fs === 0 && dt > 0) dt -= 2 * Math.PI;
  else if (fs === 1 && dt < 0) dt += 2 * Math.PI;

  const pts: Point[] = [];
  for (let k = 1; k <= steps; k += 1) {
    const t = t1 + dt * (k / steps);
    const ct = Math.cos(t);
    const st = Math.sin(t);
    pts.push([
      cosP * (rx * ct) - sinP * (ry * st) + cx,
      sinP * (rx * ct) + cosP * (ry * st) + cy,
    ]);
  }
  return pts;
}

function flattenSubpaths(d: string): Point[][] {
  const tokens = d.match(TOKEN_RE);
  if (!tokens) return [];

  const subpaths: Point[][] = [];
  let cur: Point[] = [];
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastC2: Point | null = null;
  let lastOp = '';
  let op = '';
  let i = 0;

  while (i < tokens.length) {
    const tok = tokens[i];
    if (/^[A-Za-z]$/.test(tok)) {
      op = tok;
      i += 1;
    }

    if (op === 'M') {
      if (cur.length > 0) subpaths.push(cur);
      cx = Number(tokens[i]);
      cy = Number(tokens[i + 1]);
      i += 2;
      sx = cx;
      sy = cy;
      cur = [[cx, cy]];
      lastC2 = null;
      lastOp = 'M';
      op = 'L';
    } else if (op === 'L') {
      cx = Number(tokens[i]);
      cy = Number(tokens[i + 1]);
      i += 2;
      cur.push([cx, cy]);
      lastC2 = null;
      lastOp = 'L';
    } else if (op === 'C') {
      const x1 = Number(tokens[i]);
      const y1 = Number(tokens[i + 1]);
      const x2 = Number(tokens[i + 2]);
      const y2 = Number(tokens[i + 3]);
      const x = Number(tokens[i + 4]);
      const y = Number(tokens[i + 5]);
      i += 6;
      const steps = 12;
      for (let k = 1; k <= steps; k += 1) {
        const t = k / steps;
        const mt = 1 - t;
        const mt2 = mt * mt;
        const t2 = t * t;
        cur.push([
          mt2 * mt * cx + 3 * mt2 * t * x1 + 3 * mt * t2 * x2 + t2 * t * x,
          mt2 * mt * cy + 3 * mt2 * t * y1 + 3 * mt * t2 * y2 + t2 * t * y,
        ]);
      }
      lastC2 = [x2, y2];
      cx = x;
      cy = y;
      lastOp = 'C';
    } else if (op === 'S') {
      const x2 = Number(tokens[i]);
      const y2 = Number(tokens[i + 1]);
      const x = Number(tokens[i + 2]);
      const y = Number(tokens[i + 3]);
      i += 4;
      const x1 =
        (lastOp === 'C' || lastOp === 'S') && lastC2 ? 2 * cx - lastC2[0] : cx;
      const y1 =
        (lastOp === 'C' || lastOp === 'S') && lastC2 ? 2 * cy - lastC2[1] : cy;
      const steps = 12;
      for (let k = 1; k <= steps; k += 1) {
        const t = k / steps;
        const mt = 1 - t;
        const mt2 = mt * mt;
        const t2 = t * t;
        cur.push([
          mt2 * mt * cx + 3 * mt2 * t * x1 + 3 * mt * t2 * x2 + t2 * t * x,
          mt2 * mt * cy + 3 * mt2 * t * y1 + 3 * mt * t2 * y2 + t2 * t * y,
        ]);
      }
      lastC2 = [x2, y2];
      cx = x;
      cy = y;
      lastOp = 'S';
    } else if (op === 'Q') {
      const x1 = Number(tokens[i]);
      const y1 = Number(tokens[i + 1]);
      const x = Number(tokens[i + 2]);
      const y = Number(tokens[i + 3]);
      i += 4;
      const steps = 10;
      for (let k = 1; k <= steps; k += 1) {
        const t = k / steps;
        const mt = 1 - t;
        cur.push([
          mt * mt * cx + 2 * mt * t * x1 + t * t * x,
          mt * mt * cy + 2 * mt * t * y1 + t * t * y,
        ]);
      }
      lastC2 = [x1, y1];
      cx = x;
      cy = y;
      lastOp = 'Q';
    } else if (op === 'A') {
      const rx = Number(tokens[i]);
      const ry = Number(tokens[i + 1]);
      const rot = Number(tokens[i + 2]);
      const laf = Math.trunc(Number(tokens[i + 3]));
      const sf = Math.trunc(Number(tokens[i + 4]));
      const x = Number(tokens[i + 5]);
      const y = Number(tokens[i + 6]);
      i += 7;
      cur.push(...arcToPoints(cx, cy, rx, ry, rot, laf, sf, x, y, 16));
      cx = x;
      cy = y;
      lastC2 = null;
      lastOp = 'A';
    } else if (op === 'Z' || op === 'z') {
      if (cur.length > 0) {
        subpaths.push(cur);
        cur = [];
      }
      cx = sx;
      cy = sy;
      lastC2 = null;
      lastOp = 'Z';
    } else {
      i += 1;
    }
  }

  if (cur.length > 0) subpaths.push(cur);

  // Clean consecutive duplicate vertices and redundant closing duplicates
  const cleaned: Point[][] = [];
  for (const sub of subpaths) {
    const out: Point[] = [];
    for (const p of sub) {
      if (
        out.length === 0 ||
        Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) > 1e-3
      ) {
        out.push(p);
      }
    }
    if (
      out.length > 1 &&
      Math.hypot(
        out[0][0] - out[out.length - 1][0],
        out[0][1] - out[out.length - 1][1],
      ) <= 1e-3
    ) {
      out.pop();
    }
    if (out.length > 0) cleaned.push(out);
  }
  return cleaned;
}

function signedArea(pts: readonly Point[]): number {
  let area = 0;
  const n = pts.length;
  for (let i = 0; i < n; i += 1) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    area += x1 * y2 - x2 * y1;
  }
  return 0.5 * area;
}

function cornerInfo(
  pts: readonly Point[],
  i: number,
  cyclic = true,
): { angle: number; sign: -1 | 0 | 1 } {
  const n = pts.length;
  if (!cyclic && (i <= 0 || i >= n - 1)) {
    return { angle: 0, sign: 0 };
  }
  const p0 = pts[(i - 1 + n) % n];
  const p1 = pts[i];
  const p2 = pts[(i + 1) % n];
  const v1x = p1[0] - p0[0];
  const v1y = p1[1] - p0[1];
  const v2x = p2[0] - p1[0];
  const v2y = p2[1] - p1[1];
  const l1 = Math.hypot(v1x, v1y);
  const l2 = Math.hypot(v2x, v2y);
  if (l1 < 1e-5 || l2 < 1e-5) return { angle: 0, sign: 0 };
  const cosA = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
  const angle = (Math.acos(cosA) * 180) / Math.PI;
  const cross = v1x * v2y - v1y * v2x;
  const sign: -1 | 0 | 1 = cross > 0 ? 1 : cross < 0 ? -1 : 0;
  return { angle, sign };
}

function normArcParams(pts: readonly Point[]): number[] {
  if (pts.length <= 1) return [0];
  const cum = new Float64Array(pts.length);
  for (let i = 0; i < pts.length - 1; i += 1) {
    cum[i + 1] =
      cum[i] + Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  }
  const total = cum[pts.length - 1];
  if (total < 1e-6) return Array.from({ length: pts.length }, () => 0);
  const out: number[] = new Array(pts.length);
  for (let i = 0; i < pts.length; i += 1) {
    out[i] = cum[i] / total;
  }
  return out;
}

function sampleOpenPolyline(pts: readonly Point[], uList: readonly number[]): Point[] {
  if (pts.length === 1) {
    return uList.map(() => [pts[0][0], pts[0][1]] as Point);
  }
  const cum = new Float64Array(pts.length);
  for (let i = 0; i < pts.length - 1; i += 1) {
    cum[i + 1] =
      cum[i] + Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  }
  const total = cum[pts.length - 1];
  if (total < 1e-6) {
    return uList.map(() => [pts[0][0], pts[0][1]] as Point);
  }

  const out: Point[] = [];
  let j = 0;
  for (let k = 0; k < uList.length; k += 1) {
    const target = total * uList[k];
    while (j < pts.length - 2 && cum[j + 1] < target) {
      j += 1;
    }
    const seg = cum[j + 1] - cum[j];
    const t = seg > 1e-9 ? (target - cum[j]) / seg : 0;
    out.push([
      pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t,
      pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t,
    ]);
  }
  return out;
}

function findMonotonicAnchors(
  pa: readonly Point[],
  pb: readonly Point[],
  maxDist: number,
  cornersOnly: boolean,
): Array<[number, number]> {
  const na = pa.length;
  const nb = pb.length;
  const ca: number[] = [];
  const cb: number[] = [];

  for (let i = 0; i < na; i += 1) {
    if (!cornersOnly || cornerInfo(pa, i, true).angle >= 22) ca.push(i);
  }
  for (let j = 0; j < nb; j += 1) {
    if (!cornersOnly || cornerInfo(pb, j, true).angle >= 22) cb.push(j);
  }

  const cands: Array<[number, number]> = [];
  for (let ci = 0; ci < ca.length; ci += 1) {
    const i = ca[ci];
    const [ax, ay] = pa[i];
    const sa = cornersOnly ? cornerInfo(pa, i, true).sign : 0;
    let bestJ = -1;
    let bestD = maxDist;
    for (let cj = 0; cj < cb.length; cj += 1) {
      const j = cb[cj];
      if (cornersOnly && sa !== 0 && cornerInfo(pb, j, true).sign !== sa) {
        continue;
      }
      const d = Math.hypot(ax - pb[j][0], ay - pb[j][1]);
      if (d < bestD) {
        bestD = d;
        bestJ = j;
      }
    }
    if (bestJ >= 0) cands.push([i, bestJ]);
  }

  if (cands.length < 2) return [];

  let bestChain: Array<[number, number]> = [];
  const m = cands.length;
  for (let start = 0; start < m; start += 1) {
    const [i0, j0] = cands[start];
    const chain: Array<[number, number]> = [[i0, j0]];
    let prevJRel = 0;
    for (let k = 1; k < m; k += 1) {
      const [ik, jk] = cands[(start + k) % m];
      const jRel = (jk - j0 + nb) % nb;
      if (jRel > prevJRel) {
        chain.push([ik, jk]);
        prevJRel = jRel;
      }
    }
    if (chain.length > bestChain.length) {
      bestChain = chain;
    }
  }
  return bestChain;
}

function packPoints(pts: readonly Point[], shift = 0): Float32Array {
  const n = pts.length;
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i += 1) {
    const [x, y] = pts[(i + shift) % n];
    out[i * 2] = x;
    out[i * 2 + 1] = y;
  }
  return out;
}

function resampleClosed(pts: readonly Point[], count: number): Point[] {
  const n = pts.length;
  const cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    cum[i + 1] = cum[i] + Math.hypot(x2 - x1, y2 - y1);
  }
  const total = cum[n];
  if (total < 1e-6) {
    return Array.from({ length: count }, () => [pts[0][0], pts[0][1]] as Point);
  }
  const out: Point[] = [];
  let j = 0;
  for (let k = 0; k < count; k += 1) {
    const target = total * (k / count);
    while (j < n - 1 && cum[j + 1] < target) j += 1;
    const seg = cum[j + 1] - cum[j];
    const u = seg > 1e-9 ? (target - cum[j]) / seg : 0;
    const [x1, y1] = pts[j];
    const [x2, y2] = pts[(j + 1) % n];
    out.push([x1 + (x2 - x1) * u, y1 + (y2 - y1) * u]);
  }
  return out;
}

function alignUniformFallback(
  pa: readonly Point[],
  pb: readonly Point[],
  count = FALLBACK_SAMPLES,
): GoertekAlignedSubpath {
  const ra = resampleClosed(pa, count);
  const rb = resampleClosed(pb, count);
  let bestShift = 0;
  let bestDist = Infinity;
  for (let s = 0; s < count; s += 1) {
    let dist = 0;
    for (let i = 0; i < count; i += 2) {
      const [ax, ay] = ra[i];
      const [bx, by] = rb[(i + s) % count];
      const dx = ax - bx;
      const dy = ay - by;
      dist += dx * dx + dy * dy;
    }
    if (dist < bestDist) {
      bestDist = dist;
      bestShift = s;
    }
  }
  return { a: packPoints(ra, 0), b: packPoints(rb, bestShift) };
}

/**
 * Monotonic DP matching of moving interior sharp corners with identical turn
 * sign (convex↔convex, concave↔concave) so moving bar ends like Bold Z stay
 * crisp at all intermediate t values.
 */
function matchInteriorCorners(
  spanA: readonly Point[],
  spanB: readonly Point[],
  maxDist = 15,
  degThresh = 28,
): Array<[number, number]> {
  const ca: Array<{ idx: number; sign: -1 | 0 | 1 }> = [];
  const cb: Array<{ idx: number; sign: -1 | 0 | 1 }> = [];

  for (let i = 1; i < spanA.length - 1; i += 1) {
    const info = cornerInfo(spanA, i, false);
    if (info.angle >= degThresh) ca.push({ idx: i, sign: info.sign });
  }
  for (let j = 1; j < spanB.length - 1; j += 1) {
    const info = cornerInfo(spanB, j, false);
    if (info.angle >= degThresh) cb.push({ idx: j, sign: info.sign });
  }

  if (ca.length === 0 || cb.length === 0) return [];

  const na = ca.length;
  const nb = cb.length;

  interface DpCell {
    count: number;
    negDist: number;
    kind: 'none' | 'skipA' | 'skipB' | 'match';
    prevP: number;
    prevQ: number;
  }

  const dp: DpCell[][] = Array.from({ length: na + 1 }, () =>
    Array.from({ length: nb + 1 }, () => ({
      count: 0,
      negDist: 0,
      kind: 'none' as const,
      prevP: 0,
      prevQ: 0,
    })),
  );

  const isBetter = (
    c1: number,
    d1: number,
    c2: number,
    d2: number,
  ): boolean => c1 > c2 || (c1 === c2 && d1 > d2);

  for (let p = 1; p <= na; p += 1) {
    const ia = ca[p - 1].idx;
    const sa = ca[p - 1].sign;
    const [ax, ay] = spanA[ia];
    for (let q = 1; q <= nb; q += 1) {
      const jb = cb[q - 1].idx;
      const sb = cb[q - 1].sign;

      let best: DpCell = {
        count: dp[p - 1][q].count,
        negDist: dp[p - 1][q].negDist,
        kind: 'skipA',
        prevP: p - 1,
        prevQ: q,
      };

      if (
        isBetter(dp[p][q - 1].count, dp[p][q - 1].negDist, best.count, best.negDist)
      ) {
        best = {
          count: dp[p][q - 1].count,
          negDist: dp[p][q - 1].negDist,
          kind: 'skipB',
          prevP: p,
          prevQ: q - 1,
        };
      }

      if (sa === sb) {
        const d = Math.hypot(ax - spanB[jb][0], ay - spanB[jb][1]);
        if (d <= maxDist) {
          const candCount = dp[p - 1][q - 1].count + 1;
          const candNeg = dp[p - 1][q - 1].negDist - d;
          if (isBetter(candCount, candNeg, best.count, best.negDist)) {
            best = {
              count: candCount,
              negDist: candNeg,
              kind: 'match',
              prevP: p - 1,
              prevQ: q - 1,
            };
          }
        }
      }

      dp[p][q] = best;
    }
  }

  const matches: Array<[number, number]> = [];
  let p = na;
  let q = nb;
  while (p > 0 && q > 0) {
    const cell = dp[p][q];
    if (cell.kind === 'none') break;
    if (cell.kind === 'match') {
      matches.push([ca[p - 1].idx, cb[q - 1].idx]);
    }
    p = cell.prevP;
    q = cell.prevQ;
  }
  matches.reverse();
  return matches;
}

function emitSubspan(
  sa: readonly Point[],
  sb: readonly Point[],
  outA: Point[],
  outB: Point[],
): void {
  const merged = [...normArcParams(sa), ...normArcParams(sb)].sort((x, y) => x - y);
  const uUnion: number[] = [];
  for (let m = 0; m < merged.length; m += 1) {
    if (uUnion.length === 0 || merged[m] - uUnion[uUnion.length - 1] > 1e-4) {
      uUnion.push(merged[m]);
    }
  }
  const uEmit = uUnion.length > 1 ? uUnion.slice(0, uUnion.length - 1) : [0];
  outA.push(...sampleOpenPolyline(sa, uEmit));
  outB.push(...sampleOpenPolyline(sb, uEmit));
}

/**
 * Aligns two contours using two-pass vertex anchoring:
 * 1) Stationary vertex anchors pin unchanged corners at exact coordinates.
 * 2) Sign-matched DP pins moving sharp corners (e.g. bar endpoints on Bold Z)
 *    inside each changed span so zero notches or bevels appear for 0 < t < 1.
 */
function alignAnchoredSubpath(
  pa: readonly Point[],
  pbIn: readonly Point[],
): GoertekAlignedSubpath {
  const pb = signedArea(pa) < 0 !== signedArea(pbIn) < 0 ? [...pbIn].reverse() : pbIn;
  const na = pa.length;
  const nb = pb.length;

  let anchors = findMonotonicAnchors(pa, pb, 1.8, false);
  if (anchors.length < 2) {
    anchors = findMonotonicAnchors(pa, pb, 16.0, true);
  }
  if (anchors.length < 2) {
    return alignUniformFallback(pa, pb, FALLBACK_SAMPLES);
  }

  const outA: Point[] = [];
  const outB: Point[] = [];
  const numAnchors = anchors.length;

  for (let k = 0; k < numAnchors; k += 1) {
    const [ia0, ib0] = anchors[k];
    const [ia1, ib1] = anchors[(k + 1) % numAnchors];

    const spanA: Point[] = [pa[ia0]];
    let idx = ia0;
    while (idx !== ia1) {
      idx = (idx + 1) % na;
      spanA.push(pa[idx]);
    }

    const spanB: Point[] = [pb[ib0]];
    idx = ib0;
    while (idx !== ib1) {
      idx = (idx + 1) % nb;
      spanB.push(pb[idx]);
    }

    const subAnchors: Array<[number, number]> = [
      [0, 0],
      ...matchInteriorCorners(spanA, spanB),
      [spanA.length - 1, spanB.length - 1],
    ];
    for (let s = 0; s < subAnchors.length - 1; s += 1) {
      const [a0, b0] = subAnchors[s];
      const [a1, b1] = subAnchors[s + 1];
      emitSubspan(
        spanA.slice(a0, a1 + 1),
        spanB.slice(b0, b1 + 1),
        outA,
        outB,
      );
    }
  }

  return {
    a: packPoints(outA, 0),
    b: packPoints(outB, 0),
  };
}

function alignMorphPair(baseD: string, altD: string): GoertekMorphPair {
  const sa = flattenSubpaths(baseD);
  const sb = flattenSubpaths(altD);
  if (sa.length !== sb.length || sa.length === 0) {
    return { baseD, altD, subpaths: [] };
  }

  sa.sort((p, q) => Math.abs(signedArea(q)) - Math.abs(signedArea(p)));
  sb.sort((p, q) => Math.abs(signedArea(q)) - Math.abs(signedArea(p)));

  const subpaths: GoertekAlignedSubpath[] = [];
  for (let i = 0; i < sa.length; i += 1) {
    subpaths.push(alignAnchoredSubpath(sa[i], sb[i]));
  }

  return { baseD, altD, subpaths };
}

/**
 * Precomputes vertex-anchored morph pairs between Kontrapunkt's authentic
 * straight masters and real Hard/Soft alternate masters extracted verbatim
 * from the official Goertek specimen SVG.
 */
export function buildMorphTable(glyphSet: GoertekGlyphSet): GoertekMorphTable {
  const table: GoertekMorphTable = {
    light: { soft: {}, hard: {} },
    regular: { soft: {}, hard: {} },
    bold: { soft: {}, hard: {} },
  };

  for (const w of WEIGHT_KEYS) {
    const baseMap = glyphSet.weights[w];
    for (const style of WAVE_STYLES) {
      const altMap = glyphSet[style][w];
      for (const [ch, alt] of Object.entries(altMap)) {
        const base = baseMap[ch];
        if (!base) continue;
        table[w][style][ch] = alignMorphPair(base.d, alt.d);
      }
    }
  }

  return table;
}

/**
 * Linearly interpolates between a real straight Kontrapunkt contour (t = 0)
 * and its real Hard/Soft Alternate contour (t = 1). Endpoints return the
 * exact original SVG path strings verbatim.
 */
export function interpolateMorphPair(pair: GoertekMorphPair, tIn: number): string {
  const t = Math.max(0, Math.min(1, tIn));
  if (t <= 0.005 || pair.subpaths.length === 0) return pair.baseD;
  if (t >= 0.995) return pair.altD;

  let out = '';
  for (let s = 0; s < pair.subpaths.length; s += 1) {
    const { a, b } = pair.subpaths[s];
    const len = a.length;
    for (let i = 0; i < len; i += 2) {
      const x = a[i] + (b[i] - a[i]) * t;
      const y = a[i + 1] + (b[i + 1] - a[i + 1]) * t;
      out += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    out += 'Z';
  }
  return out;
}
