import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import { useWebGLActive } from '../hooks/useWebGLActive';
import { useLanguage } from '../i18n/LanguageContext';
import './VinylSleeve3D.css';

export type VinylViewMode = 'front' | 'inner' | 'back' | 'outer';

export interface VinylViewOption {
  mode: VinylViewMode;
  label: string;
}

export interface VinylSleeve3DProps {
  frontSrc: string;
  backSrc: string;
  spineSrc: string;
  innerLeftSrc?: string;
  innerRightSrc?: string;
  /** Optional authentic diagonal cut-out corner fraction on outer-top corner (e.g. 0.069) */
  cornerCut?: number;
  views: VinylViewOption[];
  initialView?: VinylViewMode;
  descriptor?: string;
  ariaLabel: string;
}

interface Pose {
  alpha: number; // Front board angle around Y at spine (0 = right +X, -PI = open inner -X, +PI = flipped behind -X)
  beta: number; // Back board angle around Y at spine (0 = right +X behind front, +PI = open outer -X)
  shiftX: number; // Horizontal centering offset in world units
  openness: number; // 0 = closed square, 1 = wide open spread (for synced contact shadow & descriptor)
}

const BOARD_W = 0.94;
const BOARD_H = 0.94;
const BOARD_T = 0.011;
const SPINE_W = 0.024;
const SPINE_HALF = SPINE_W * 0.5;
const MAX_TILT_Y = 0.052; // ~3.0 deg
const MAX_TILT_X = 0.038; // ~2.2 deg

const POSES: Record<VinylViewMode, Pose> = {
  front: {
    alpha: 0,
    beta: 0,
    shiftX: -BOARD_W * 0.5,
    openness: 0,
  },
  outer: {
    alpha: 0.055,
    beta: Math.PI - 0.055,
    shiftX: 0,
    openness: 1,
  },
  back: {
    alpha: Math.PI,
    beta: Math.PI,
    shiftX: BOARD_W * 0.5,
    openness: 0,
  },
  inner: {
    alpha: -(Math.PI - 0.055),
    beta: -0.055,
    shiftX: 0,
    openness: 1,
  },
};

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function projectMinNdcX(vp: Float32Array, model: Float32Array, pts: [number, number, number][]): number {
  const mvp = mat4Multiply(vp, model);
  let minX = Infinity;
  for (const [x, y, z] of pts) {
    const cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12];
    const cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
    if (cw > 0.0001) {
      const ndcX = cx / cw;
      if (ndcX < minX) minX = ndcX;
    }
  }
  return minX;
}

/** Projects the exact resting leftmost visual edge of a vinyl pose into CSS pixels inside .vinyl3d__viewport */
function projectPoseLeftPx(pose: Pose, vp: Float32Array, vpW: number): number {
  const rootM = mat4Translate(pose.shiftX, 0, 0);
  const frontM = mat4Multiply(rootM, mat4RotateY(pose.alpha));
  const backM = mat4Multiply(rootM, mat4RotateY(pose.beta));
  const spineM = mat4Multiply(rootM, mat4RotateY((pose.alpha + pose.beta) * 0.5));

  const zF0 = 0.001;
  const zF1 = 0.001 + BOARD_T;
  const zB0 = -(0.001 + BOARD_T);
  const zB1 = -0.001;
  const sX = -(0.001 + BOARD_T);

  const minNdc = Math.min(
    projectMinNdcX(vp, frontM, [
      [0, 0, zF0],
      [0, 0, zF1],
      [BOARD_W, 0, zF0],
      [BOARD_W, 0, zF1],
    ]),
    projectMinNdcX(vp, backM, [
      [0, 0, zB0],
      [0, 0, zB1],
      [BOARD_W, 0, zB0],
      [BOARD_W, 0, zB1],
    ]),
    projectMinNdcX(vp, spineM, [
      [sX, 0, -SPINE_HALF],
      [sX, 0, SPINE_HALF],
    ]),
  );

  // Canvas has CSS inset: -18% -10% (left = -0.10 * vpW, width = 1.20 * vpW)
  return (-0.1 + (minNdc * 0.5 + 0.5) * 1.2) * vpW;
}

function lerpPose(a: Pose, b: Pose, t: number): Pose {
  return {
    alpha: lerpNum(a.alpha, b.alpha, t),
    beta: lerpNum(a.beta, b.beta, t),
    shiftX: lerpNum(a.shiftX, b.shiftX, t),
    openness: lerpNum(a.openness, b.openness, t),
  };
}

/* ============================================================================
   GLSL SHADERS — TEXTURED CARDBOARD VINYL JACKET WITH SATIN SHEEN & CREASE AO
   ============================================================================ */

const SLEEVE_VERT = `
precision mediump float;

attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec2 aUV;
attribute float aSpineDist;

uniform mat4 uMVP;
uniform mat4 uModel;

varying vec2 vUV;
varying vec3 vWorldNorm;
varying vec3 vWorldPos;
varying float vSpineDist;

void main() {
  vUV = aUV;
  vSpineDist = aSpineDist;
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNorm = normalize((uModel * vec4(aNorm, 0.0)).xyz);
  gl_Position = uMVP * vec4(aPos, 1.0);
}
`;

const SLEEVE_FRAG = `
precision mediump float;

uniform sampler2D uTex;
uniform float uUseTex;
uniform vec3 uSolidColor;
uniform float uCreaseAO;

varying vec2 vUV;
varying vec3 vWorldNorm;
varying vec3 vWorldPos;
varying float vSpineDist;

void main() {
  vec3 baseCol = uUseTex > 0.5 ? texture2D(uTex, vUV).rgb : uSolidColor;

  vec3 N = normalize(vWorldNorm);
  vec3 L = normalize(vec3(-0.24, 0.36, 1.0));
  vec3 V = normalize(vec3(0.0, 0.0, 3.6) - vWorldPos);
  vec3 H = normalize(L + V);

  float ndl = max(dot(N, L), 0.0);
  float diffuse = 0.72 + 0.30 * ndl;

  float spec = pow(max(dot(N, H), 0.0), 22.0) * 0.06;
  float crease = 1.0 - uCreaseAO * exp(-vSpineDist * 18.0);

  vec3 col = clamp(baseCol * diffuse * crease + vec3(spec * 1.0, spec * 0.98, spec * 0.94), 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
}
`;

/* ============================================================================
   MINIMAL 4x4 MATRIX UTILITIES
   ============================================================================ */

function mat4Identity(): Float32Array {
  const out = new Float32Array(16);
  out[0] = 1;
  out[5] = 1;
  out[10] = 1;
  out[15] = 1;
  return out;
}

function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

function mat4Multiply(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col += 1) {
    for (let row = 0; row < 4; row += 1) {
      out[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

function mat4Translate(x: number, y: number, z: number): Float32Array {
  const out = mat4Identity();
  out[12] = x;
  out[13] = y;
  out[14] = z;
  return out;
}

function mat4RotateX(rad: number): Float32Array {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const out = mat4Identity();
  out[5] = c;
  out[6] = s;
  out[9] = -s;
  out[10] = c;
  return out;
}

function mat4RotateY(rad: number): Float32Array {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const out = mat4Identity();
  out[0] = c;
  out[2] = -s;
  out[8] = s;
  out[10] = c;
  return out;
}

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.error('[VinylSleeve3D] Shader error:', gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function createProgram(gl: WebGLRenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error('[VinylSleeve3D] Link error:', gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function pushTri(
  out: number[],
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  n: [number, number, number],
  uv0: [number, number],
  uv1: [number, number],
  uv2: [number, number],
  sd: [number, number, number],
) {
  out.push(
    p0[0], p0[1], p0[2], n[0], n[1], n[2], uv0[0], uv0[1], sd[0],
    p1[0], p1[1], p1[2], n[0], n[1], n[2], uv1[0], uv1[1], sd[1],
    p2[0], p2[1], p2[2], n[0], n[1], n[2], uv2[0], uv2[1], sd[2],
  );
}

/** Appends a single quad (2 triangles) with stride 9: x,y,z, nx,ny,nz, u,v, spineDist */
function pushQuad(
  out: number[],
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  n: [number, number, number],
  uvs: [[number, number], [number, number], [number, number], [number, number]],
  sd: [number, number, number, number],
) {
  pushTri(out, p0, p1, p2, n, uvs[0], uvs[1], uvs[2], [sd[0], sd[1], sd[2]]);
  pushTri(out, p0, p2, p3, n, uvs[0], uvs[2], uvs[3], [sd[0], sd[2], sd[3]]);
}

interface BoardGeometry {
  plusZ: Float32Array;
  minusZ: Float32Array;
  edges: Float32Array;
}

/**
 * Builds a rigid vinyl board extending from x=x0 (spine hinge) to x=x1, thickness z0..z1.
 * When `cornerCut > 0`, cleanly chamfers the outer-top corner (x1, y1) with a true 3D cardboard bevel.
 */
function buildBoardGeometry(
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  cornerCut = 0,
): BoardGeometry {
  const y0 = -BOARD_H * 0.5;
  const y1 = BOARD_H * 0.5;
  const w = x1 - x0;
  const h = y1 - y0;
  const c = Math.max(0, Math.min(0.25, cornerCut));

  const plusZ: number[] = [];
  const minusZ: number[] = [];
  const edges: number[] = [];
  const uv0: [[number, number], [number, number], [number, number], [number, number]] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];

  if (c > 0.001) {
    // 5-vertex convex polygon (CCW in +Z):
    // v0=(x0,y0), v1=(x1,y0), v2=(x1, y1 - c*h), v3=(x1 - c*w, y1), v4=(x0,y1)
    const xc = x1 - c * w;
    const yc = y1 - c * h;

    const pPlus: [number, number, number][] = [
      [x0, y0, z1],
      [x1, y0, z1],
      [x1, yc, z1],
      [xc, y1, z1],
      [x0, y1, z1],
    ];
    const uvPlus: [number, number][] = [
      [0, 1],
      [1, 1],
      [1, c],
      [1 - c, 0],
      [0, 0],
    ];
    const sdPlus = [0, 1, 1, 1 - c, 0];

    // Triangle fan from v0 for +Z face
    for (let i = 1; i < 4; i += 1) {
      pushTri(
        plusZ,
        pPlus[0],
        pPlus[i],
        pPlus[i + 1],
        [0, 0, 1],
        uvPlus[0],
        uvPlus[i],
        uvPlus[i + 1],
        [sdPlus[0], sdPlus[i], sdPlus[i + 1]],
      );
    }

    // -Z face (reversed winding, u = 1 - uPlus so artwork is unmirrored when flipped ±PI!)
    const pMinus: [number, number, number][] = [
      [x0, y0, z0],
      [x1, y0, z0],
      [x1, yc, z0],
      [xc, y1, z0],
      [x0, y1, z0],
    ];
    const uvMinus: [number, number][] = [
      [1, 1],
      [0, 1],
      [0, c],
      [c, 0],
      [1, 0],
    ];
    for (let i = 1; i < 4; i += 1) {
      pushTri(
        minusZ,
        pMinus[0],
        pMinus[i + 1],
        pMinus[i],
        [0, 0, -1],
        uvMinus[0],
        uvMinus[i + 1],
        uvMinus[i],
        [sdPlus[0], sdPlus[i + 1], sdPlus[i]],
      );
    }

    // 5 solid 3D cardboard edge walls including the 45-degree saw-cut bevel
    const invSqrt2 = 0.70710678;
    // Right edge (up to cut)
    pushQuad(edges, [x1, y0, z1], [x1, y0, z0], [x1, yc, z0], [x1, yc, z1], [1, 0, 0], uv0, [1, 1, 1, 1]);
    // Diagonal saw-cut bevel edge
    pushQuad(
      edges,
      [x1, yc, z1],
      [x1, yc, z0],
      [xc, y1, z0],
      [xc, y1, z1],
      [invSqrt2, invSqrt2, 0],
      uv0,
      [1, 1, 1 - c, 1 - c],
    );
    // Top edge (left of cut)
    pushQuad(edges, [x0, y1, z1], [xc, y1, z1], [xc, y1, z0], [x0, y1, z0], [0, 1, 0], uv0, [0, 1 - c, 1 - c, 0]);
    // Bottom edge
    pushQuad(edges, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], uv0, [0, 1, 1, 0]);
    // Spine-side edge
    pushQuad(edges, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], uv0, [0, 0, 0, 0]);
  } else {
    // Standard 4-corner vinyl jacket board
    pushQuad(
      plusZ,
      [x0, y0, z1],
      [x1, y0, z1],
      [x1, y1, z1],
      [x0, y1, z1],
      [0, 0, 1],
      [
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0],
      ],
      [0, 1, 1, 0],
    );
    pushQuad(
      minusZ,
      [x1, y0, z0],
      [x0, y0, z0],
      [x0, y1, z0],
      [x1, y1, z0],
      [0, 0, -1],
      [
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0],
      ],
      [1, 0, 0, 1],
    );
    pushQuad(edges, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], uv0, [1, 1, 1, 1]);
    pushQuad(edges, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], uv0, [0, 0, 0, 0]);
    pushQuad(edges, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], uv0, [0, 1, 1, 0]);
    pushQuad(edges, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], uv0, [0, 1, 1, 0]);
  }

  return {
    plusZ: new Float32Array(plusZ),
    minusZ: new Float32Array(minusZ),
    edges: new Float32Array(edges),
  };
}

interface SpineGeometry {
  outerFace: Float32Array;
  sideWalls: Float32Array;
}

/**
 * Watertight physical vinyl spine at x=0:
 * - Outer textured face at x0 = -(0.001 + BOARD_T), flush with Front & Back outer faces in 'outer' spread.
 * - Closed +Z, -Z, top, and bottom walls bridging cleanly into x=0 so there is ZERO hollow gap when closed!
 * - Recessed inner backing (no +X face protruding into +Z when opened into 'inner' gatefold!).
 */
function buildSpineGeometry(): SpineGeometry {
  const y0 = -BOARD_H * 0.5;
  const y1 = BOARD_H * 0.5;
  const z0 = -SPINE_HALF;
  const z1 = SPINE_HALF;
  const x0 = -(0.001 + BOARD_T);
  const x1 = 0.0005;

  const outerFace: number[] = [];
  pushQuad(
    outerFace,
    [x0, y0, z0],
    [x0, y0, z1],
    [x0, y1, z1],
    [x0, y1, z0],
    [-1, 0, 0],
    [
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ],
    [0.5, 0.5, 0.5, 0.5],
  );

  const sideWalls: number[] = [];
  const uv0: [[number, number], [number, number], [number, number], [number, number]] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  // Front-facing side wall (+Z) and back-facing side wall (-Z) close the spine solidly against the boards!
  pushQuad(sideWalls, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], uv0, [0, 0, 0, 0]);
  pushQuad(sideWalls, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], uv0, [0, 0, 0, 0]);
  // Top & bottom caps
  pushQuad(sideWalls, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], uv0, [0.5, 0.5, 0.5, 0.5]);
  pushQuad(sideWalls, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], uv0, [0.5, 0.5, 0.5, 0.5]);

  return {
    outerFace: new Float32Array(outerFace),
    sideWalls: new Float32Array(sideWalls),
  };
}

export function VinylSleeve3D({
  frontSrc,
  backSrc,
  spineSrc,
  innerLeftSrc,
  innerRightSrc,
  cornerCut = 0,
  views,
  initialView = 'outer',
  descriptor,
  ariaLabel,
}: VinylSleeve3DProps) {
  const { t } = useLanguage();
  const safeInitial = views.some((v) => v.mode === initialView) ? initialView : views[0].mode;
  const [activeView, setActiveView] = useState<VinylViewMode>(safeInitial);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const probeColRef = useRef<HTMLDivElement | null>(null);
  const stageRowRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glActive = useWebGLActive(viewportRef);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const descriptorRef = useRef<HTMLParagraphElement | null>(null);

  const animRef = useRef({
    currentPose: { ...POSES[safeInitial] },
    fromPose: { ...POSES[safeInitial] },
    midPose: null as Pose | null,
    toPose: { ...POSES[safeInitial] },
    animStart: 0,
    animDuration: 0,
    isAnimating: false,
    rotX: 0,
    rotY: 0,
    targetRotX: 0,
    targetRotY: 0,
  });

  const rafRef = useRef<number | null>(null);
  const requestDrawRef = useRef<() => void>(() => {});

  // Align open album width cleanly from the left edge of the side preview rail to the right editorial edge
  const measureLayout = useCallback(() => {
    const root = rootRef.current;
    const probe = probeColRef.current;
    const stageRow = stageRowRef.current;
    if (!root || !probe || !stageRow) return;

    const fullW = root.getBoundingClientRect().width;
    if (fullW <= 0) return;

    if (window.innerWidth <= 920) {
      stageRow.style.marginLeft = '0px';
      stageRow.style.width = '100%';
      return;
    }

    const rootRect = root.getBoundingClientRect();
    const probeRect = probe.getBoundingClientRect();
    const colLeft = probeRect.left - rootRect.left;
    const colW = probeRect.width;
    const thumbW = Math.min(156, Math.max(108, Math.round(colW * 0.26)));
    const railGap = 24;
    const targetLeft = Math.max(24, colLeft - thumbW - railGap);
    const targetWidth = Math.max(colW, fullW - targetLeft);

    stageRow.style.marginLeft = `${targetLeft.toFixed(2)}px`;
    stageRow.style.width = `${targetWidth.toFixed(2)}px`;
  }, []);

  useLayoutEffect(() => {
    measureLayout();
    const root = rootRef.current;
    if (!root) return;
    const ro = new ResizeObserver(() => {
      measureLayout();
      requestDrawRef.current();
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, [measureLayout]);

  const selectView = useCallback((nextMode: VinylViewMode) => {
    setActiveView((prevMode) => {
      if (prevMode === nextMode) return prevMode;
      const st = animRef.current;
      const now = performance.now();

      const from = { ...st.currentPose };
      let to = { ...POSES[nextMode] };

      // Direct physical fold between inner (-PI, 0) and back (-PI, -PI) — never detours through front!
      if (prevMode === 'inner' && nextMode === 'back') {
        to = {
          alpha: -Math.PI,
          beta: -Math.PI,
          shiftX: BOARD_W * 0.5,
          openness: 0,
        };
      } else if (prevMode === 'back' && nextMode === 'inner') {
        if (from.alpha > 0) {
          from.alpha -= Math.PI * 2;
          from.beta -= Math.PI * 2;
        }
      } else if (prevMode === 'back' && (nextMode === 'outer' || nextMode === 'front')) {
        if (from.alpha < 0) {
          from.alpha += Math.PI * 2;
          from.beta += Math.PI * 2;
        }
      }

      const crossingClosed =
        (prevMode === 'inner' && nextMode === 'outer') ||
        (prevMode === 'outer' && nextMode === 'inner');

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (reduced) {
        st.currentPose = to;
        st.fromPose = to;
        st.midPose = null;
        st.toPose = to;
        st.isAnimating = false;
      } else {
        st.fromPose = from;
        st.toPose = to;
        st.midPose = crossingClosed ? { ...POSES.front } : null;
        st.animStart = now;
        // Identical 780ms pace across every single-step fold on both albums
        st.animDuration = crossingClosed ? 1150 : 780;
        st.isAnimating = true;
      }

      requestDrawRef.current();
      return nextMode;
    });
  }, []);

  const cycleView = useCallback(
    (step: 1 | -1) => {
      const idx = views.findIndex((v) => v.mode === activeView);
      const next = views[(idx + step + views.length) % views.length];
      if (next) selectView(next.mode);
    },
    [views, activeView, selectView],
  );

  useEffect(() => {
    if (!glActive) return;
    const canvas = canvasRef.current;
    const viewport = viewportRef.current;
    if (!canvas || !viewport) return;

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
    });
    if (!gl) return;

    const prog = createProgram(gl, SLEEVE_VERT, SLEEVE_FRAG);
    if (!prog) return;

    const loc = {
      aPos: gl.getAttribLocation(prog, 'aPos'),
      aNorm: gl.getAttribLocation(prog, 'aNorm'),
      aUV: gl.getAttribLocation(prog, 'aUV'),
      aSpineDist: gl.getAttribLocation(prog, 'aSpineDist'),
      uMVP: gl.getUniformLocation(prog, 'uMVP'),
      uModel: gl.getUniformLocation(prog, 'uModel'),
      uTex: gl.getUniformLocation(prog, 'uTex'),
      uUseTex: gl.getUniformLocation(prog, 'uUseTex'),
      uSolidColor: gl.getUniformLocation(prog, 'uSolidColor'),
      uCreaseAO: gl.getUniformLocation(prog, 'uCreaseAO'),
    };

    const frontGeo = buildBoardGeometry(0.0, BOARD_W, 0.001, 0.001 + BOARD_T, cornerCut);
    const backGeo = buildBoardGeometry(0.0, BOARD_W, -(0.001 + BOARD_T), -0.001, cornerCut);
    const spineGeo = buildSpineGeometry();

    const makeBuf = (data: Float32Array) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return { buf: b, count: data.length / 9 };
    };

    const bufs = {
      frontPlusZ: makeBuf(frontGeo.plusZ),
      frontMinusZ: makeBuf(frontGeo.minusZ),
      frontEdges: makeBuf(frontGeo.edges),
      backPlusZ: makeBuf(backGeo.plusZ),
      backMinusZ: makeBuf(backGeo.minusZ),
      backEdges: makeBuf(backGeo.edges),
      spineOuter: makeBuf(spineGeo.outerFace),
      spineSides: makeBuf(spineGeo.sideWalls),
    };

    const makePlaceholderTex = (rgb: [number, number, number]) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([rgb[0], rgb[1], rgb[2], 255]),
      );
      return t;
    };

    const placeholderTex = makePlaceholderTex([224, 219, 210]);
    const loadedTextures: WebGLTexture[] = [];
    const texMap: Record<string, WebGLTexture | null> = {
      front: placeholderTex,
      back: placeholderTex,
      spine: placeholderTex,
      innerLeft: null,
      innerRight: null,
    };

    let cancelled = false;
    const loadTex = (key: keyof typeof texMap, src?: string) => {
      if (!src) return;
      const img = new Image();
      img.decoding = 'async';
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled || gl.isContextLost()) return;
        const tex = gl.createTexture();
        if (!tex) return;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        texMap[key] = tex;
        loadedTextures.push(tex);
        requestDrawRef.current();
      };
      img.src = src;
    };

    loadTex('front', frontSrc);
    loadTex('back', backSrc);
    loadTex('spine', spineSrc);
    loadTex('innerLeft', innerLeftSrc);
    loadTex('innerRight', innerRightSrc);

    const resizeCanvas = () => {
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2.5);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const drawPart = (
      part: { buf: WebGLBuffer | null; count: number },
      model: Float32Array,
      vp: Float32Array,
      tex: WebGLTexture | null,
      solidColor: [number, number, number],
      creaseAO: number,
    ) => {
      if (!part.buf) return;
      const mvp = mat4Multiply(vp, model);
      gl.bindBuffer(gl.ARRAY_BUFFER, part.buf);
      const stride = 9 * 4;
      gl.enableVertexAttribArray(loc.aPos);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(loc.aNorm);
      gl.vertexAttribPointer(loc.aNorm, 3, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(loc.aUV);
      gl.vertexAttribPointer(loc.aUV, 2, gl.FLOAT, false, stride, 6 * 4);
      gl.enableVertexAttribArray(loc.aSpineDist);
      gl.vertexAttribPointer(loc.aSpineDist, 1, gl.FLOAT, false, stride, 8 * 4);

      gl.uniformMatrix4fv(loc.uMVP, false, mvp);
      gl.uniformMatrix4fv(loc.uModel, false, model);
      gl.uniform1f(loc.uCreaseAO, creaseAO);

      if (tex) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(loc.uTex, 0);
        gl.uniform1f(loc.uUseTex, 1);
      } else {
        gl.uniform1f(loc.uUseTex, 0);
        gl.uniform3f(loc.uSolidColor, solidColor[0], solidColor[1], solidColor[2]);
      }

      gl.drawArrays(gl.TRIANGLES, 0, part.count);
    };

    const renderFrame = (now: number) => {
      rafRef.current = null;
      const st = animRef.current;
      let needsNext = false;

      let rawT = 1;
      if (st.isAnimating) {
        rawT = Math.min(1, Math.max(0, (now - st.animStart) / Math.max(1, st.animDuration)));
        if (st.midPose) {
          if (rawT < 0.5) {
            st.currentPose = lerpPose(st.fromPose, st.midPose, easeInOutCubic(rawT / 0.5));
          } else {
            st.currentPose = lerpPose(st.midPose, st.toPose, easeInOutCubic((rawT - 0.5) / 0.5));
          }
        } else {
          st.currentPose = lerpPose(st.fromPose, st.toPose, easeInOutCubic(rawT));
        }

        if (rawT >= 1) {
          st.currentPose = { ...st.toPose };
          st.isAnimating = false;
        } else {
          needsNext = true;
        }
      }

      const tiltLerp = 0.12;
      st.rotX += (st.targetRotX - st.rotX) * tiltLerp;
      st.rotY += (st.targetRotY - st.rotY) * tiltLerp;
      if (
        Math.abs(st.targetRotX - st.rotX) > 0.0004 ||
        Math.abs(st.targetRotY - st.rotY) > 0.0004
      ) {
        needsNext = true;
      } else {
        st.rotX = st.targetRotX;
        st.rotY = st.targetRotY;
      }

      const pose = st.currentPose;

      resizeCanvas();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(prog);

      const aspect = canvas.width / Math.max(1, canvas.height);
      const fovRad = (27 * Math.PI) / 180;
      const proj = mat4Perspective(fovRad, aspect, 0.1, 20.0);
      const view = mat4Translate(0, 0, -2.78);
      const vp = mat4Multiply(proj, view);

      // Sync grounded contact shadow width with open/closed state
      if (shadowRef.current) {
        const sx = 0.5 + 0.46 * pose.openness;
        const shX = (-st.rotY * 85).toFixed(1);
        const shY = (12 + st.rotX * 65).toFixed(1);
        shadowRef.current.style.transform = `translate3d(${shX}px, ${shY}px, 0) scaleX(${sx.toFixed(3)})`;
      }

      // Position vertical descriptor at an exact, constant 10px gap from the model's projected left edge
      if (descriptorRef.current) {
        if (window.innerWidth > 920) {
          const vpW = viewport.clientWidth;
          let edgeShiftPx: number;
          if (st.isAnimating) {
            const fromPx = projectPoseLeftPx(st.fromPose, vp, vpW);
            const toPx = projectPoseLeftPx(st.toPose, vp, vpW);
            if (st.midPose) {
              const midPx = projectPoseLeftPx(st.midPose, vp, vpW);
              edgeShiftPx =
                rawT < 0.5
                  ? lerpNum(fromPx, midPx, easeInOutCubic(rawT / 0.5))
                  : lerpNum(midPx, toPx, easeInOutCubic((rawT - 0.5) / 0.5));
            } else {
              edgeShiftPx = lerpNum(fromPx, toPx, easeInOutCubic(rawT));
            }
          } else {
            edgeShiftPx = projectPoseLeftPx(pose, vp, vpW);
          }
          descriptorRef.current.style.transform = `translate3d(${edgeShiftPx.toFixed(2)}px, 0, 0)`;
        } else {
          descriptorRef.current.style.transform = '';
        }
      }

      const tiltM = mat4Multiply(mat4RotateX(st.rotX), mat4RotateY(st.rotY));
      const rootM = mat4Multiply(tiltM, mat4Translate(pose.shiftX, 0, 0));

      const frontM = mat4Multiply(rootM, mat4RotateY(pose.alpha));
      const backM = mat4Multiply(rootM, mat4RotateY(pose.beta));
      const spineAngle = (pose.alpha + pose.beta) * 0.5;
      const spineM = mat4Multiply(rootM, mat4RotateY(spineAngle));

      const creaseAO = 0.14 * pose.openness;
      const cardboardEdge: [number, number, number] = [0.76, 0.72, 0.65];
      const innerPaperFallback: [number, number, number] = [0.91, 0.89, 0.85];

      // Draw Front board (+Z = Front art, -Z = Inner Left art or warm paper)
      drawPart(bufs.frontPlusZ, frontM, vp, texMap.front, cardboardEdge, creaseAO);
      drawPart(bufs.frontMinusZ, frontM, vp, texMap.innerLeft, innerPaperFallback, creaseAO);
      drawPart(bufs.frontEdges, frontM, vp, null, cardboardEdge, 0);

      // Draw Back board (+Z = Inner Right art or warm paper, -Z = Back art)
      drawPart(bufs.backPlusZ, backM, vp, texMap.innerRight, innerPaperFallback, creaseAO);
      drawPart(bufs.backMinusZ, backM, vp, texMap.back, cardboardEdge, creaseAO);
      drawPart(bufs.backEdges, backM, vp, null, cardboardEdge, 0);

      // Draw Watertight Spine (flush outer artwork + solid side walls; stays behind inner crease)
      drawPart(bufs.spineOuter, spineM, vp, texMap.spine, cardboardEdge, 0.05);
      drawPart(bufs.spineSides, spineM, vp, null, cardboardEdge, 0);

      if (needsNext) {
        rafRef.current = requestAnimationFrame(renderFrame);
      }
    };

    requestDrawRef.current = () => {
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(renderFrame);
    };

    requestDrawRef.current();

    const ro = new ResizeObserver(() => requestDrawRef.current());
    ro.observe(viewport);

    return () => {
      cancelled = true;
      ro.disconnect();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      for (const t of loadedTextures) {
        gl.deleteTexture(t);
      }
      if (placeholderTex) gl.deleteTexture(placeholderTex);
      for (const b of Object.values(bufs)) {
        if (b.buf) gl.deleteBuffer(b.buf);
      }
      gl.deleteProgram(prog);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [glActive, frontSrc, backSrc, spineSrc, innerLeftSrc, innerRightSrc, cornerCut]);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    const st = animRef.current;
    st.targetRotY = nx * MAX_TILT_Y;
    st.targetRotX = ny * MAX_TILT_X;
    requestDrawRef.current();
  };

  const handlePointerLeave = () => {
    const st = animRef.current;
    st.targetRotX = 0;
    st.targetRotY = 0;
    requestDrawRef.current();
  };

  return (
    <div ref={rootRef} className="vinyl3d">
      <div className="vinyl3d__probe-grid" aria-hidden="true">
        <div ref={probeColRef} className="vinyl3d__probe-col" />
      </div>

      <div ref={stageRowRef} className="vinyl3d__stage-row">
        {descriptor && (
          <p ref={descriptorRef} className="vinyl3d__descriptor">
            {descriptor}
          </p>
        )}

        <div
          ref={viewportRef}
          className="vinyl3d__viewport"
          role="button"
          tabIndex={0}
          aria-label={t(
            `${ariaLabel}. Ракурс: ${views.find((v) => v.mode === activeView)?.label ?? activeView}. Нажмите, чтобы переключить ракурс`,
            `${ariaLabel}. View: ${views.find((v) => v.mode === activeView)?.label ?? activeView}. Click to switch view`,
          )}
          onClick={() => cycleView(1)}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
              e.preventDefault();
              cycleView(1);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              cycleView(-1);
            }
          }}
        >
          <div ref={shadowRef} className="vinyl3d__shadow" aria-hidden="true" />
          {glActive && <canvas ref={canvasRef} className="vinyl3d__canvas" />}
        </div>
      </div>
    </div>
  );
}
