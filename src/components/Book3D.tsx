import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { useWebGLActive } from '../hooks/useWebGLActive';
import { useLanguage } from '../i18n/LanguageContext';
import './Book3D.css';

export interface Book3DSpread {
  id: string;
  label: string;
  src: string;
  /** True for a single right-hand cover/title page that should be composited onto textured parchment */
  isSingleCover?: boolean;
  /** True for non-stop filler pages that only flash past during multi-leaf cascades */
  isFiller?: boolean;
  /** Optional physical page number (e.g. 16, 32, 80...) — when gap > 2, turns a solid thick chunk of pages together! */
  pageNumber?: number;
}

export interface Book3DCoverConfig {
  /** Front hardcover image (when set, renders a true rigid closing cover centered when closed) */
  frontSrc: string;
  frontLabel?: string;
  /** Back hardcover image (when set, closes onto centered back cover and flips 180° showing spine) */
  backSrc?: string;
  backLabel?: string;
  /** Optional spine texture visible on the left edge when closed and across front during back->front flip */
  spineSrc?: string;
  /** Base RGB [0..1] for hardcover boards / spine cloth if no spineSrc */
  boardColor?: [number, number, number];
  /** Base RGB [0..1] for layered paper block edges */
  paperEdgeColor?: [number, number, number];
  /** 'hardcover' (default thick overhanging boards) or 'brochure' (thin flush-trimmed saddle-stitched zine) */
  binding?: 'hardcover' | 'brochure';
}

export interface Book3DTargetRequest {
  index: number;
  seq: number;
}

interface Book3DProps {
  spreads: Book3DSpread[];
  initialSpread?: number;
  /** Full 2-page spread width / height ratio (defaults to 1.40 for portrait spreads) */
  spreadAspect?: number;
  /** Optional rigid hardcover & spine setup for authentic closed/open/back transitions */
  cover?: Book3DCoverConfig;
  /** Whether a covered book starts closed on front cover ('front') or open ('open') */
  initialCoverMode?: 'front' | 'open';
  /** Animated jump trigger when external UI (e.g. text hover/click) selects a spread */
  targetRequest?: Book3DTargetRequest | null;
  /** Spread indices to keep warm in GPU cache for instant linked navigation */
  preloadIndices?: number[];
  /** When true without cover.backSrc, advancing past the last spread closes back to front cover / spread 0 */
  closeToCoverAtEnd?: boolean;
  ariaLabel?: string;
}

interface CoverAnim {
  kind: 'openFront' | 'closeFront' | 'closeBack' | 'openBack' | 'flipSpine';
  startTime: number;
  durationMs: number;
  fromYaw: number;
  toYaw: number;
  /** Spread index shown inside while front/back board swings */
  spreadIdx: number;
}

interface FlyingLeaf {
  sheetIdx: number; // physical sheet: front = spread[sheetIdx], back = spread[sheetIdx + 1]
  dir: 1 | -1; // 1: right -> left (0 -> 1), -1: left -> right (1 -> 0)
  startProgress: number; // initial progress when this flight segment started
  progress: number; // 0 (right stack) -> 1 (left stack)
  targetProgress: number; // 1 or 0
  startTime: number;
  durationMs: number;
  isEaseLerp: boolean; // used for scrubbing and idle auto-flip
  isAutoTurn: boolean;
  curlBiasY: number;
}

interface PendingLeaf {
  sheetIdx: number;
  dir: 1 | -1;
  curlBiasY: number;
  durationMs: number;
}

/* ============================================================================
   GLSL SHADERS — SOFT CURVED PAPER, SEAMLESS SPINE, PIXEL-SMOOTH DECKLE EDGES
   ============================================================================ */

const PAGE_VERT = `
precision mediump float;

attribute vec2 aUV;

uniform mat4 uMVP;
uniform float uMode;        // 0 = left resting, 1 = right resting, 2 = turning leaf
uniform float uProgress;    // 0 (right) -> 1 (left)
uniform float uSpineZ;      // shared center spine crease Z (no vertical cliff!)
uniform float uStackZ;      // resting stack top Z (or right stack Z for turning leaf)
uniform float uLeftStackZ;  // left stack top Z (for turning leaf)
uniform float uPageW;
uniform float uPageH;
uniform float uCurlBiasY;   // -0.5..+0.5 vertical grab bias (Apple Books corner curl)
uniform float uSeed;
uniform float uArchScale;   // 1.0 when open, smoothly 0 -> 1 during cover opening (zero cover Z-poking!)
uniform float uChunkOffset; // 0 for single leaf, +/- half thickness for turning a whole page-chunk

varying vec2 vUV;
varying vec3 vNormal;
varying float vSpineDist;

const float PI = 3.14159265359;

vec3 evalPagePos(vec2 uv) {
  float u = uv.x;
  float v = uv.y;
  float y = (v - 0.5) * uPageH;

  // Smooth continuous rise from shared spineZ into the resting stack height + gentle arch
  float spineRise = smoothstep(0.0, 0.22, u);
  float arch = 0.036 * uArchScale * sin(u * PI) * smoothstep(0.0, 0.18, u);

  if (uMode < 0.5) {
    float x = -u * uPageW;
    float z = mix(uSpineZ, uStackZ, spineRise) + arch;
    return vec3(x, y, z);
  } else if (uMode < 1.5) {
    float x = u * uPageW;
    float z = mix(uSpineZ, uStackZ, spineRise) + arch;
    return vec3(x, y, z);
  } else {
    float p = clamp(uProgress, 0.0, 1.0);
    float bend = sin(p * PI);

    // Thick page chunks flex slightly more stiffly than a single thin sheet
    float stiff = 1.0 - min(0.55, abs(uChunkOffset) * 32.0);
    float cornerTilt = (v - 0.5 - uCurlBiasY * 0.85) * 0.22 * u * stiff;
    float lag = bend * (0.48 * stiff * pow(max(u, 0.0001), 1.32) - cornerTilt);
    float theta = clamp(p * PI - lag, 0.0, PI);

    float r = u * uPageW;
    float x = cos(theta) * r;

    float targetStackZ = mix(uStackZ, uLeftStackZ, p);
    float baseZ = mix(uSpineZ, targetStackZ, spineRise) + 0.0022 * bend;
    float restArch = arch * (1.0 - 0.68 * bend);
    float liftZ = sin(theta) * r + bend * 0.052 * stiff * sin(u * PI);
    float z = baseZ + restArch + liftZ;
    return vec3(x, y, z);
  }
}

void main() {
  vUV = aUV;
  vSpineDist = aUV.x;

  vec3 pos = evalPagePos(aUV);

  float eps = 0.014;
  vec3 dU = (aUV.x < 0.98)
    ? (evalPagePos(vec2(aUV.x + eps, aUV.y)) - pos)
    : (pos - evalPagePos(vec2(aUV.x - eps, aUV.y)));
  vec3 dV = (aUV.y < 0.98)
    ? (evalPagePos(vec2(aUV.x, aUV.y + eps)) - pos)
    : (pos - evalPagePos(vec2(aUV.x, aUV.y - eps)));
  vec3 n = (uMode < 0.5) ? normalize(cross(dV, dU)) : normalize(cross(dU, dV));
  vNormal = n;

  // Offset top/bottom faces of a thick turning page-chunk along its surface normal
  pos += n * uChunkOffset;

  gl_Position = uMVP * vec4(pos, 1.0);
}
`;

const PAGE_FRAG = `
precision mediump float;

uniform sampler2D uFrontTex;
uniform sampler2D uBackTex;
uniform float uMode;        // 0 = left resting, 1 = right resting, 2 = turning leaf
uniform float uTurnShadow;  // 0..1 shadow strength cast by turning leaves onto resting stack
uniform float uTurnSide;    // 0..1 weighted position of turning leaves (0 = right, 1 = left)
uniform float uSeed;        // physical sheet seed (identical during turn and at rest)
uniform float uChunkOffset; // >0 front face only, <0 back face only, 0 double-sided

varying vec2 vUV;
varying vec3 vNormal;
varying float vSpineDist;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  if (uChunkOffset > 0.0001 && !gl_FrontFacing) discard;
  if (uChunkOffset < -0.0001 && gl_FrontFacing) discard;
  vec2 texUV;
  vec3 col;
  vec3 normal = normalize(vNormal);

  if (uMode < 0.5) {
    texUV = vec2(0.5 - vUV.x * 0.5, 1.0 - vUV.y);
    col = texture2D(uFrontTex, texUV).rgb;
  } else if (uMode < 1.5) {
    texUV = vec2(0.5 + vUV.x * 0.5, 1.0 - vUV.y);
    col = texture2D(uFrontTex, texUV).rgb;
  } else {
    if (gl_FrontFacing) {
      texUV = vec2(0.5 + vUV.x * 0.5, 1.0 - vUV.y);
      col = texture2D(uFrontTex, texUV).rgb;
    } else {
      texUV = vec2(0.5 - vUV.x * 0.5, 1.0 - vUV.y);
      col = texture2D(uBackTex, texUV).rgb;
      normal = -normal;
    }
  }

  // Subtle tactile rag-paper micro-grain
  float coarsePaper = valueNoise(vUV * vec2(26.0, 36.0)) - 0.5;
  float fineGrain = valueNoise(vUV * vec2(120.0, 160.0)) - 0.5;
  float paperMicro = 1.0 + coarsePaper * 0.012 + fineGrain * 0.010;

  vec3 nPerturbed = normalize(normal + vec3(fineGrain * 0.035, coarsePaper * 0.025, 0.0));

  vec3 lightDir = normalize(vec3(-0.26, 0.42, 0.94));
  float ndl = max(dot(nPerturbed, lightDir), 0.0);
  float lighting = 0.74 + 0.28 * ndl;

  float gutterAO = 1.0 - 0.28 * exp(-vSpineDist * 14.5) - 0.07 * exp(-vSpineDist * 4.5);

  float castShadow = 1.0;
  if (uMode < 1.5 && uTurnShadow > 0.001) {
    float onLeft = (uMode < 0.5) ? 1.0 : 0.0;
    float sideWeight = mix(1.0 - uTurnSide, uTurnSide, onLeft);
    float spreadReach = 0.20 + 0.80 * sideWeight;
    float falloff = exp(-vSpineDist / max(0.08, spreadReach * 0.58));
    castShadow = 1.0 - 0.36 * uTurnShadow * sideWeight * falloff;
  }

  float outerVignette = 1.0 - 0.045 * smoothstep(0.90, 1.0, vSpineDist);
  float vertVignette = 1.0 - 0.03 * smoothstep(0.91, 1.0, abs(vUV.y * 2.0 - 1.0));

  // Subtle per-pixel hand-cut 16th-century deckle silhouette
  float waveR = (
    sin(vUV.y * 19.0 + uSeed * 3.1) * 0.46 +
    sin(vUV.y * 43.0 + uSeed * 7.3) * 0.32 +
    sin(vUV.y * 83.0 + uSeed * 2.1) * 0.22
  ) * 0.5 + 0.5;
  float marginR = 0.0026 * waveR;

  float waveT = (
    sin(vUV.x * 16.0 + uSeed * 4.7) * 0.56 +
    sin(vUV.x * 38.0 + uSeed * 1.9) * 0.44
  ) * 0.5 + 0.5;
  float marginT = 0.0020 * waveT;

  float waveB = (
    sin(vUV.x * 18.0 + uSeed * 6.2) * 0.56 +
    sin(vUV.x * 41.0 + uSeed * 3.4) * 0.44
  ) * 0.5 + 0.5;
  float marginB = 0.0020 * waveB;

  float aaU = 1.0 - smoothstep(1.0 - marginR - 0.0014, 1.0 - marginR, vUV.x);
  float aaTop = 1.0 - smoothstep(1.0 - marginT - 0.0010, 1.0 - marginT, vUV.y);
  float aaBot = smoothstep(marginB, marginB + 0.0010, vUV.y);
  float edgeAA = aaU * aaTop * aaBot;
  if (edgeAA < 0.003) {
    discard;
  }

  vec3 finalCol = col * paperMicro * lighting * gutterAO * castShadow * outerVignette * vertVignette;
  gl_FragColor = vec4(finalCol * edgeAA, edgeAA);
}
`;

const SOLID_VERT = `
precision mediump float;

attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec2 aUV;
attribute float aStripe;

uniform mat4 uMVP;
uniform mat4 uModel;

varying vec3 vNorm;
varying vec2 vUV;
varying float vStripe;
varying vec3 vPos;

void main() {
  vNorm = normalize(mat3(uModel) * aNorm);
  vUV = aUV;
  vStripe = aStripe;
  vPos = aPos;
  gl_Position = uMVP * vec4(aPos, 1.0);
}
`;

const SOLID_FRAG = `
precision mediump float;

uniform sampler2D uTex;
uniform float uUseTex;
uniform vec3 uColor;
uniform float uIsPaperEdge;
uniform float uIsShadow;

varying vec3 vNorm;
varying vec2 vUV;
varying float vStripe;
varying vec3 vPos;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.1);
  return fract(p.x * p.y);
}

void main() {
  if (uIsShadow > 0.5) {
    vec2 q = abs(vPos.xy) - vec2(0.70, 0.49);
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    float alpha = 0.30 * exp(-max(0.0, d) * 7.0) * smoothstep(0.28, 0.0, d);
    gl_FragColor = vec4(0.10, 0.08, 0.06, alpha);
    return;
  }

  vec3 lightDir = normalize(vec3(-0.32, 0.44, 0.88));
  vec3 n = normalize(vNorm);
  if (!gl_FrontFacing) {
    n = -n;
  }
  float ndl = max(dot(n, lightDir), 0.0);
  float shade = uUseTex > 1.5 ? (0.74 + 0.28 * ndl) : uUseTex > 0.5 ? (0.68 + 0.34 * ndl) : (0.58 + 0.42 * ndl);

  vec3 col = (uUseTex > 0.5 ? texture2D(uTex, vUV).rgb : uColor) * shade;
  if (uUseTex > 1.5) {
    // Match PAGE_FRAG spine gutter shadow seamlessly so cover-open never pops!
    float spineDist = clamp(abs(vUV.x - 0.5) * 2.0, 0.0, 1.0);
    float gutterAO = 1.0 - 0.28 * exp(-spineDist * 14.5) - 0.07 * exp(-spineDist * 4.5);
    col *= gutterAO;
  } else if (uUseTex > 0.5) {
    // Tactile hardcover edge bevel & gentle studio lighting gradient so closed cover feels physical & 3D even straight-on
    float edgeL = smoothstep(0.0, 0.022, vUV.x);
    float edgeR = smoothstep(0.0, 0.022, 1.0 - vUV.x);
    float edgeT = smoothstep(0.0, 0.018, vUV.y);
    float edgeB = smoothstep(0.0, 0.018, 1.0 - vUV.y);
    float bevel = 0.92 + 0.08 * (edgeL * edgeR * edgeT * edgeB);
    float sheen = 1.0 + (0.045 * (1.0 - vUV.x) + 0.035 * (1.0 - vUV.y) - 0.04);
    col *= bevel * sheen;
  } else {
    if (uIsPaperEdge > 1.5) {
      // Crisp dense stacked page layers along a turning multi-page chunk ribbon
      float layer = sin(vStripe * 96.0);
      float fine = sin(vStripe * 210.0) * 0.35;
      float grain = hash21(floor(vPos.xy * 150.0)) - 0.5;
      col *= (0.90 + 0.085 * layer + 0.025 * fine + 0.02 * grain);
    } else if (uIsPaperEdge > 0.5) {
      float layer = sin(vStripe * 320.0 + sin(vPos.y * 18.0) * 1.4);
      float grain = hash21(floor(vPos.xy * 120.0)) - 0.5;
      col *= (0.93 + 0.065 * layer + 0.03 * grain);
    } else {
      float grain = hash21(floor(vPos.xy * 160.0)) - 0.5;
      col *= (0.96 + 0.08 * grain);
    }
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

/* ============================================================================
   MINIMAL 4x4 MATRIX MATH (column-major for WebGL)
   ============================================================================ */

function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1.0 / Math.tan(fovRad * 0.5);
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
  const out = new Float32Array(16);
  out[0] = 1;
  out[5] = 1;
  out[10] = 1;
  out[15] = 1;
  out[12] = x;
  out[13] = y;
  out[14] = z;
  return out;
}

function mat4RotateX(rad: number): Float32Array {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const out = new Float32Array(16);
  out[0] = 1;
  out[5] = c;
  out[6] = s;
  out[9] = -s;
  out[10] = c;
  out[15] = 1;
  return out;
}

function mat4RotateY(rad: number): Float32Array {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const out = new Float32Array(16);
  out[0] = c;
  out[2] = -s;
  out[5] = 1;
  out[8] = s;
  out[10] = c;
  out[15] = 1;
  return out;
}

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('[Book3D] Shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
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
    console.error('[Book3D] Program link error:', gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function buildGridUV(cols: number, rows: number): { verts: Float32Array; indices: Uint16Array } {
  const verts = new Float32Array((cols + 1) * (rows + 1) * 2);
  let vi = 0;
  for (let r = 0; r <= rows; r += 1) {
    const v = r / rows;
    for (let c = 0; c <= cols; c += 1) {
      const u = c / cols;
      verts[vi++] = u;
      verts[vi++] = v;
    }
  }
  const indices = new Uint16Array(cols * rows * 6);
  let ii = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const i0 = r * (cols + 1) + c;
      const i1 = i0 + 1;
      const i2 = i0 + (cols + 1);
      const i3 = i2 + 1;
      indices[ii++] = i0;
      indices[ii++] = i1;
      indices[ii++] = i2;
      indices[ii++] = i1;
      indices[ii++] = i3;
      indices[ii++] = i2;
    }
  }
  return { verts, indices };
}

function pushSolidQuadUV(
  out: number[],
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  d: [number, number, number],
  n: [number, number, number],
  uvs: [[number, number], [number, number], [number, number], [number, number]] = [
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0],
  ],
) {
  const pts: readonly [[number, number, number], [number, number]][] = [
    [a, uvs[0]],
    [b, uvs[1]],
    [c, uvs[2]],
    [a, uvs[0]],
    [c, uvs[2]],
    [d, uvs[3]],
  ];
  for (const [p, uv] of pts) {
    out.push(p[0], p[1], p[2], n[0], n[1], n[2], uv[0], uv[1], p[2]);
  }
}

function appendBox(
  out: number[],
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  skipFaces: { plusZ?: boolean; minusZ?: boolean; minusX?: boolean } = {},
) {
  if (!skipFaces.plusZ) {
    pushSolidQuadUV(out, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
  }
  if (!skipFaces.minusZ) {
    pushSolidQuadUV(out, [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [0, 0, -1]);
  }
  pushSolidQuadUV(out, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]);
  if (!skipFaces.minusX) {
    pushSolidQuadUV(out, [x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [-1, 0, 0]);
  }
  pushSolidQuadUV(out, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
  pushSolidQuadUV(out, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
}

function paintAntiqueParchment(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#eee7d6');
  grad.addColorStop(0.55, '#eae2ce');
  grad.addColorStop(1, '#e3dac3');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 650; i += 1) {
    const rx = rand() * w;
    const ry = rand() * h;
    const rr = 0.8 + rand() * 3.0;
    const alpha = 0.008 + rand() * 0.018;
    ctx.fillStyle = rand() > 0.45 ? `rgba(138, 118, 88, ${alpha})` : `rgba(255, 252, 242, ${alpha})`;
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.fill();
  }

  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.28, w * 0.5, h * 0.5, w * 0.86);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(110, 92, 64, 0.075)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

/** Graceful organic paper curve: unhurried lift, smooth mid-air arc, soft landing */
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) * 0.5;
}

const PAGE_W = 0.7;
const MAX_TILT_Y = 0.042; // ~2.4 deg
const MAX_TILT_X = 0.032; // ~1.8 deg
const MAX_CACHED_TEXTURES = 28;

export function Book3D({
  spreads,
  initialSpread = 0,
  spreadAspect = 1.4,
  cover,
  initialCoverMode = 'open',
  targetRequest = null,
  preloadIndices = [],
  closeToCoverAtEnd = false,
  ariaLabel,
}: Book3DProps) {
  const { t } = useLanguage();
  const resolvedAriaLabel =
    ariaLabel ??
    t('Интерактивная 3D-книга с перелистыванием страниц', 'Interactive 3D page-turning book');
  const safeSpreadAspect = Math.max(0.8, Math.min(3.4, spreadAspect));
  const pageH = (2 * PAGE_W) / safeSpreadAspect;
  const viewportAspect = safeSpreadAspect * (1.44 / 1.4);
  const safeInitial = Math.max(0, Math.min(spreads.length - 1, initialSpread));
  const hasCover = Boolean(cover);
  const startMode: 'front' | 'open' = hasCover ? initialCoverMode : 'open';

  const [currentSpread, setCurrentSpread] = useState(safeInitial);
  const [coverModeUi, setCoverModeUi] = useState<'front' | 'open' | 'back'>(startMode);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const glActive = useWebGLActive(viewportRef);
  const preloadIndicesRef = useRef(preloadIndices);
  preloadIndicesRef.current = preloadIndices;

  const stateRef = useRef({
    spread: safeInitial,
    coverMode: startMode as 'front' | 'open' | 'back',
    coverAnim: null as CoverAnim | null,
    flyingLeaves: [] as FlyingLeaf[],
    pendingQueue: [] as PendingLeaf[],
    nextLaunchAt: 0,
    staggerMs: 145,
    pendingReturnGoal: null as number | null,
    scrubbing: false,
    rotX: 0,
    rotY: 0,
    targetRotX: 0,
    targetRotY: 0,
    pointerDown: false,
    isHovered: false,
    lastInteractAt: 0,
    downX: 0,
    downY: 0,
    lastX: 0,
    lastTime: 0,
    velX: 0,
    downOnRight: true,
    curlBiasY: 0,
    isNearViewport: false,
    isVisibleInViewport: false,
  });

  const rafRef = useRef<number | null>(null);
  const requestDrawRef = useRef<() => void>(() => {});
  const ensureTexturesRef = useRef<(centerIdx: number, rangeEndIdx?: number) => void>(() => {});
  const flipToSpreadRef = useRef<(targetIdx: number, biasY?: number) => void>(() => {});

  const firstRealSpreadIdx = spreads.findIndex((s) => !s.isFiller);
  const safeFirstReal = firstRealSpreadIdx >= 0 ? firstRealSpreadIdx : 0;
  let safeLastReal = spreads.length - 1;
  while (safeLastReal > safeFirstReal && spreads[safeLastReal]?.isFiller) {
    safeLastReal -= 1;
  }

  const findNextRealSpread = useCallback(
    (fromIdx: number, dir: 1 | -1): number => {
      let i = fromIdx + dir;
      while (i >= 0 && i < spreads.length) {
        if (!spreads[i]?.isFiller) return i;
        i += dir;
      }
      return -1;
    },
    [spreads],
  );

  const launchLeaf = useCallback((leafSpec: PendingLeaf, now: number) => {
    const st = stateRef.current;
    const initProgress = leafSpec.dir === 1 ? 0 : 1;
    st.flyingLeaves.push({
      sheetIdx: leafSpec.sheetIdx,
      dir: leafSpec.dir,
      startProgress: initProgress,
      progress: initProgress,
      targetProgress: leafSpec.dir === 1 ? 1 : 0,
      startTime: now,
      durationMs: leafSpec.durationMs,
      isEaseLerp: false,
      isAutoTurn: false,
      curlBiasY: leafSpec.curlBiasY,
    });
    const visualTo = leafSpec.dir === 1 ? leafSpec.sheetIdx + 1 : leafSpec.sheetIdx;
    setCurrentSpread(visualTo);
    ensureTexturesRef.current(visualTo);
  }, []);

  /** Enqueues simultaneous overlapping multi-leaf cascade from `fromSpread` to `toSpread` */
  const enqueueCascade = useCallback(
    (fromSpread: number, toSpread: number, biasY: number) => {
      const st = stateRef.current;
      const distance = Math.abs(toSpread - fromSpread);
      if (distance === 0) return;

      const dir: 1 | -1 = toSpread > fromSpread ? 1 : -1;
      // Check whether intermediate pages are filler pages (dense fast thumb-riffle so interior isn't exposed!)
      let hasFillerBetween = false;
      for (let i = 1; i < distance; i += 1) {
        const midIdx = dir === 1 ? fromSpread + i : fromSpread - i;
        if (spreads[midIdx]?.isFiller) {
          hasFillerBetween = true;
          break;
        }
      }

      const staggerMs = hasFillerBetween
        ? Math.max(12, Math.min(24, Math.round(400 / distance)))
        : distance <= 5
          ? 195
          : distance <= 10
            ? 140
            : Math.max(24, Math.round(960 / distance));
      st.staggerMs = staggerMs;

      const queue: PendingLeaf[] = [];
      for (let i = 0; i < distance; i += 1) {
        const sheetIdx = dir === 1 ? fromSpread + i : fromSpread - 1 - i;
        const isLast = i === distance - 1;
        const baseDur = hasFillerBetween
          ? isLast
            ? 740
            : 320
          : isLast
            ? distance > 12
              ? 860
              : 920
            : distance > 12
              ? 560
              : 780;
        queue.push({
          sheetIdx,
          dir,
          curlBiasY: biasY + ((i % 3) - 1) * 0.03,
          durationMs: baseDur,
        });
      }

      const now = performance.now();
      const first = queue.shift();
      st.pendingQueue = queue;
      st.nextLaunchAt = now + staggerMs;
      if (first) {
        launchLeaf(first, now);
      }
      requestDrawRef.current();
    },
    [launchLeaf, spreads],
  );

  const startCoverAnim = useCallback(
    (
      kind: CoverAnim['kind'],
      spreadIdx: number,
      fromYaw = 0,
      toYaw = 0,
      targetMode: 'front' | 'open' | 'back',
    ) => {
      const st = stateRef.current;
      st.flyingLeaves = [];
      st.pendingQueue = [];
      st.pendingReturnGoal = null;

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      ensureTexturesRef.current(spreadIdx);

      if (reduced) {
        st.coverAnim = null;
        st.coverMode = targetMode;
        st.spread = spreadIdx;
        setCoverModeUi(targetMode);
        setCurrentSpread(spreadIdx);
        requestDrawRef.current();
        return;
      }

      st.spread = spreadIdx;
      setCurrentSpread(spreadIdx);
      setCoverModeUi(targetMode);
      st.coverAnim = {
        kind,
        startTime: performance.now(),
        durationMs: kind === 'flipSpine' ? 1160 : 960,
        fromYaw,
        toYaw,
        spreadIdx,
      };
      requestDrawRef.current();
    },
    [],
  );

  /** Single-page gentle turn (or sparse jump / cover close-open when configured) */
  const startSingleTurn = useCallback(
    (direction: 1 | -1, biasY = 0, auto = false) => {
      const st = stateRef.current;
      if (st.coverAnim) return;
      st.pendingQueue = [];
      st.pendingReturnGoal = null;

      if (st.flyingLeaves.length > 0 && !st.scrubbing) {
        const last = st.flyingLeaves[st.flyingLeaves.length - 1];
        const settled = last.dir === 1 ? last.sheetIdx + 1 : last.sheetIdx;
        st.spread = settled;
        st.flyingLeaves = [];
      }

      // 1) Closed on Front Hardcover
      if (cover && st.coverMode === 'front') {
        if (direction === 1 || auto) {
          startCoverAnim('openFront', safeFirstReal, 0, 0, 'open');
        } else if (cover.backSrc) {
          startCoverAnim('flipSpine', st.spread, 0, Math.PI, 'back');
        } else {
          startCoverAnim('openFront', safeLastReal, 0, 0, 'open');
        }
        return;
      }

      // 2) Closed on Back Hardcover
      if (cover && st.coverMode === 'back') {
        if (direction === 1 || auto) {
          startCoverAnim('flipSpine', safeFirstReal, Math.PI, 0, 'front');
        } else {
          startCoverAnim('openBack', safeLastReal, 0, 0, 'open');
        }
        return;
      }

      // 3) Open interior spreads — advance to next real (non-filler) stop
      const nextReal = findNextRealSpread(st.spread, direction);
      if (nextReal === -1) {
        if (direction === 1) {
          if (cover?.backSrc) {
            startCoverAnim('closeBack', safeLastReal, 0, 0, 'back');
            return;
          }
          if (cover?.frontSrc) {
            startCoverAnim('closeFront', st.spread, 0, 0, 'front');
            return;
          }
          if (closeToCoverAtEnd) {
            flipToSpreadRef.current(0, biasY);
            return;
          }
          if (auto) {
            const target = Math.min(1, spreads.length - 1);
            if (target !== st.spread) flipToSpreadRef.current(target, biasY);
          }
        } else if (cover?.frontSrc) {
          startCoverAnim('closeFront', st.spread, 0, 0, 'front');
        }
        return;
      }

      const dist = Math.abs(nextReal - st.spread);
      if (dist > 1) {
        flipToSpreadRef.current(nextReal, biasY);
        return;
      }

      const target = nextReal;
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        st.spread = target;
        setCurrentSpread(target);
        ensureTexturesRef.current(target);
        requestDrawRef.current();
        return;
      }

      const actualDir: 1 | -1 = target > st.spread ? 1 : -1;
      const sheetIdx = actualDir === 1 ? st.spread : st.spread - 1;
      const initProgress = actualDir === 1 ? 0 : 1;
      st.flyingLeaves.push({
        sheetIdx,
        dir: actualDir,
        startProgress: initProgress,
        progress: initProgress,
        targetProgress: actualDir === 1 ? 1 : 0,
        startTime: performance.now(),
        durationMs: auto ? 1100 : 880,
        isEaseLerp: auto,
        isAutoTurn: auto,
        curlBiasY: biasY,
      });

      setCurrentSpread(target);
      ensureTexturesRef.current(target);
      requestDrawRef.current();
    },
    [
      cover,
      spreads.length,
      closeToCoverAtEnd,
      safeFirstReal,
      safeLastReal,
      findNextRealSpread,
      startCoverAnim,
    ],
  );

  /** Interactive navigation toward `targetIdx` using simultaneous fanned page turns */
  const flipToSpread = useCallback(
    (targetIdx: number, biasY = -0.14) => {
      const clamped = Math.max(0, Math.min(spreads.length - 1, targetIdx));
      const st = stateRef.current;
      st.lastInteractAt = performance.now();

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        st.flyingLeaves = [];
        st.pendingQueue = [];
        st.pendingReturnGoal = null;
        st.spread = clamped;
        setCurrentSpread(clamped);
        ensureTexturesRef.current(clamped);
        requestDrawRef.current();
        return;
      }

      ensureTexturesRef.current(st.spread, clamped);

      // If idle (zero leaves in flight), start a crisp multi-leaf cascade immediately
      if (st.flyingLeaves.length === 0 && st.pendingQueue.length === 0) {
        if (st.spread === clamped) return;
        st.pendingReturnGoal = null;
        enqueueCascade(st.spread, clamped, biasY);
        return;
      }

      // Single leaf in flight (e.g. hover back-and-forth or interrupting idle auto-turn):
      // redirect or reverse that exact leaf seamlessly from its current mid-air progress!
      if (st.flyingLeaves.length === 1 && st.pendingQueue.length === 0) {
        const leaf = st.flyingLeaves[0];
        const leftSpread = leaf.sheetIdx + 1;
        const rightSpread = leaf.sheetIdx;
        if (clamped === leftSpread || clamped === rightSpread) {
          const desiredTarget = clamped === leftSpread ? 1 : 0;
          const desiredDir: 1 | -1 = desiredTarget === 1 ? 1 : -1;
          const remainingFrac = Math.max(0.22, Math.abs(desiredTarget - leaf.progress));
          if (leaf.targetProgress !== desiredTarget || leaf.isAutoTurn) {
            leaf.dir = desiredDir;
            leaf.startProgress = leaf.progress;
            leaf.targetProgress = desiredTarget;
            leaf.startTime = performance.now();
            leaf.durationMs = Math.round(900 * remainingFrac);
            leaf.isEaseLerp = false;
            leaf.isAutoTurn = false;
            leaf.curlBiasY = biasY;
            setCurrentSpread(clamped);
          }
          st.pendingReturnGoal = null;
          requestDrawRef.current();
          return;
        }
        if (leaf.isAutoTurn) {
          // Promote auto-turn leaf to normal interactive speed before extending
          const remainingFrac = Math.max(0.22, Math.abs(leaf.targetProgress - leaf.progress));
          leaf.startProgress = leaf.progress;
          leaf.startTime = performance.now();
          leaf.durationMs = Math.round(780 * remainingFrac);
          leaf.isEaseLerp = false;
          leaf.isAutoTurn = false;
        }
      }

      // Already mid-cascade or finishing a turn: inspect active direction
      const activeDir =
        st.flyingLeaves[0]?.dir ?? st.pendingQueue[0]?.dir ?? (clamped > st.spread ? 1 : -1);
      const lastScheduled =
        st.pendingQueue.length > 0
          ? st.pendingQueue[st.pendingQueue.length - 1]
          : st.flyingLeaves[st.flyingLeaves.length - 1];
      const scheduledTip = lastScheduled
        ? lastScheduled.dir === 1
          ? lastScheduled.sheetIdx + 1
          : lastScheduled.sheetIdx
        : st.spread;

      if (scheduledTip === clamped && st.pendingReturnGoal === null) return;

      // Same direction continuation or extension: append or trim unlaunched leaves seamlessly!
      if ((clamped - scheduledTip) * activeDir > 0) {
        st.pendingReturnGoal = null;
        const extraDist = Math.abs(clamped - scheduledTip);
        for (let i = 0; i < extraDist; i += 1) {
          const s = activeDir === 1 ? scheduledTip + i : scheduledTip - 1 - i;
          st.pendingQueue.push({
            sheetIdx: s,
            dir: activeDir,
            curlBiasY: biasY,
            durationMs: i === extraDist - 1 ? 920 : 780,
          });
        }
        requestDrawRef.current();
        return;
      }

      // Target is behind scheduled tip: drop unlaunched future sheets first
      st.pendingQueue = [];
      const inFlightTip =
        st.flyingLeaves.length > 0
          ? activeDir === 1
            ? Math.max(...st.flyingLeaves.map((l) => l.sheetIdx)) + 1
            : Math.min(...st.flyingLeaves.map((l) => l.sheetIdx))
          : st.spread;

      if (inFlightTip === clamped) {
        st.pendingReturnGoal = null;
        return;
      }

      if ((clamped - inFlightTip) * activeDir > 0) {
        // Re-extend forward from trimmed in-flight tip
        st.pendingReturnGoal = null;
        const dist = Math.abs(clamped - inFlightTip);
        for (let i = 0; i < dist; i += 1) {
          const s = activeDir === 1 ? inFlightTip + i : inFlightTip - 1 - i;
          st.pendingQueue.push({
            sheetIdx: s,
            dir: activeDir,
            curlBiasY: biasY,
            durationMs: i === dist - 1 ? 920 : 780,
          });
        }
        requestDrawRef.current();
      } else {
        // Opposite direction: let active leaves finish landing cleanly, then launch return cascade
        st.pendingReturnGoal = clamped;
        ensureTexturesRef.current(inFlightTip, clamped);
        requestDrawRef.current();
      }
    },
    [spreads.length, enqueueCascade],
  );

  flipToSpreadRef.current = flipToSpread;

  useEffect(() => {
    if (!targetRequest) return;
    flipToSpread(targetRequest.index, -0.14);
  }, [targetRequest, flipToSpread]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      stateRef.current.isNearViewport = true;
      stateRef.current.isVisibleInViewport = true;
      ensureTexturesRef.current(stateRef.current.spread);
      return;
    }

    const preloadIo = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            stateRef.current.isNearViewport = true;
            ensureTexturesRef.current(stateRef.current.spread);
            requestDrawRef.current();
          }
        }
      },
      { rootMargin: '360px 0px 360px 0px' },
    );

    const visibleIo = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          stateRef.current.isVisibleInViewport = entry.isIntersecting;
        }
      },
      { threshold: 0.25 },
    );

    preloadIo.observe(el);
    visibleIo.observe(el);
    return () => {
      preloadIo.disconnect();
      visibleIo.disconnect();
    };
  }, []);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const timer = window.setInterval(() => {
      const st = stateRef.current;
      if (
        !st.isVisibleInViewport ||
        st.isHovered ||
        st.pointerDown ||
        st.scrubbing ||
        st.coverAnim ||
        st.flyingLeaves.length > 0 ||
        st.pendingQueue.length > 0
      ) {
        return;
      }
      if (performance.now() - st.lastInteractAt < 8500) {
        return;
      }
      startSingleTurn(1, -0.15, true);
    }, 9000);

    return () => window.clearInterval(timer);
  }, [startSingleTurn]);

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

    const pageProg = createProgram(gl, PAGE_VERT, PAGE_FRAG);
    const solidProg = createProgram(gl, SOLID_VERT, SOLID_FRAG);
    if (!pageProg || !solidProg) return;

    const grid = buildGridUV(28, 16);
    const gridVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, gridVBO);
    gl.bufferData(gl.ARRAY_BUFFER, grid.verts, gl.STATIC_DRAW);

    const gridIBO = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIBO);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, grid.indices, gl.STATIC_DRAW);

    const solidVBO = gl.createBuffer();

    const phCanvas = document.createElement('canvas');
    phCanvas.width = 256;
    phCanvas.height = 180;
    const phCtx = phCanvas.getContext('2d');
    if (phCtx) paintAntiqueParchment(phCtx, 256, 180);

    const placeholderTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, placeholderTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, phCanvas);

    let cancelled = false;
    const texCache = new Map<string, { tex: WebGLTexture; lastUsed: number }>();
    const loadingSet = new Set<string>();
    let useClock = 0;

    let coverFrontTex: WebGLTexture | null = null;
    let coverBackTex: WebGLTexture | null = null;
    let coverSpineTex: WebGLTexture | null = null;

    const loadStaticTex = (src: string | undefined, onReady: (tex: WebGLTexture) => void) => {
      if (!src) return;
      const img = new Image();
      img.decoding = 'async';
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const finish = () => {
          if (cancelled || gl.isContextLost()) return;
          const tex = gl.createTexture();
          if (!tex) return;
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          onReady(tex);
          requestDrawRef.current();
        };
        if (typeof img.decode === 'function') {
          img.decode().then(finish, finish);
        } else {
          finish();
        }
      };
      img.src = src;
    };

    if (cover) {
      loadStaticTex(cover.frontSrc, (t) => {
        coverFrontTex = t;
      });
      loadStaticTex(cover.backSrc, (t) => {
        coverBackTex = t;
      });
      loadStaticTex(cover.spineSrc, (t) => {
        coverSpineTex = t;
      });
    }

    const getCacheKey = (idx: number) => {
      const item = spreads[idx];
      return item.isSingleCover ? `${idx}:${item.src}` : item.src;
    };

    const uploadTexture = (cacheKey: string, source: TexImageSource) => {
      if (cancelled || gl.isContextLost()) return;
      const tex = gl.createTexture();
      if (!tex) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

      useClock += 1;
      texCache.set(cacheKey, { tex, lastUsed: useClock });

      if (texCache.size > MAX_CACHED_TEXTURES) {
        const pinnedKeys = new Set<string>();
        const cur = stateRef.current.spread;
        for (let d = -1; d <= 1; d += 1) {
          const i = cur + d;
          if (i >= 0 && i < spreads.length) pinnedKeys.add(getCacheKey(i));
        }
        for (const pIdx of preloadIndicesRef.current) {
          if (pIdx >= 0 && pIdx < spreads.length) pinnedKeys.add(getCacheKey(pIdx));
        }
        let evictKey: string | null = null;
        let oldest = Infinity;
        for (const [k, entry] of texCache.entries()) {
          if (pinnedKeys.has(k)) continue;
          if (entry.lastUsed < oldest) {
            oldest = entry.lastUsed;
            evictKey = k;
          }
        }
        if (evictKey !== null) {
          const evicted = texCache.get(evictKey);
          if (evicted) gl.deleteTexture(evicted.tex);
          texCache.delete(evictKey);
        }
      }

      requestDrawRef.current();
    };

    const loadSpreadTexture = (idx: number) => {
      if (idx < 0 || idx >= spreads.length) return;
      const cacheKey = getCacheKey(idx);
      if (texCache.has(cacheKey) || loadingSet.has(cacheKey)) return;
      loadingSet.add(cacheKey);

      const item = spreads[idx];
      const img = new Image();
      img.decoding = 'async';
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const finish = () => {
          loadingSet.delete(cacheKey);
          if (item.isSingleCover) {
            const off = document.createElement('canvas');
            const halfW = Math.round(500 * safeSpreadAspect);
            off.width = halfW * 2;
            off.height = 1000;
            const ctx = off.getContext('2d');
            if (ctx) {
              paintAntiqueParchment(ctx, halfW, 1000);
              ctx.drawImage(img, halfW, 0, halfW, 1000);
              uploadTexture(cacheKey, off);
              return;
            }
          }
          uploadTexture(cacheKey, img);
        };
        if (typeof img.decode === 'function') {
          img.decode().then(finish, finish);
        } else {
          finish();
        }
      };
      img.onerror = () => {
        loadingSet.delete(cacheKey);
      };
      img.src = item.src;
    };

    const getTexture = (idx: number): WebGLTexture => {
      if (idx < 0 || idx >= spreads.length) return placeholderTex!;
      const cacheKey = getCacheKey(idx);
      const entry = texCache.get(cacheKey);
      if (entry) {
        useClock += 1;
        entry.lastUsed = useClock;
        return entry.tex;
      }
      loadSpreadTexture(idx);
      return placeholderTex!;
    };

    ensureTexturesRef.current = (centerIdx: number, rangeEndIdx?: number) => {
      if (!stateRef.current.isNearViewport) return;
      loadSpreadTexture(centerIdx);
      loadSpreadTexture(centerIdx + 1);
      loadSpreadTexture(centerIdx - 1);
      loadSpreadTexture(centerIdx + 2);
      loadSpreadTexture(centerIdx - 2);
      for (const pinnedIdx of preloadIndicesRef.current) {
        loadSpreadTexture(pinnedIdx);
      }
      if (rangeEndIdx !== undefined) {
        const lo = Math.max(0, Math.min(centerIdx, rangeEndIdx));
        const hi = Math.min(spreads.length - 1, Math.max(centerIdx, rangeEndIdx));
        for (let i = lo; i <= hi; i += 1) {
          loadSpreadTexture(i);
        }
      }
    };

    const pLoc = {
      aUV: gl.getAttribLocation(pageProg, 'aUV'),
      uMVP: gl.getUniformLocation(pageProg, 'uMVP'),
      uMode: gl.getUniformLocation(pageProg, 'uMode'),
      uProgress: gl.getUniformLocation(pageProg, 'uProgress'),
      uSpineZ: gl.getUniformLocation(pageProg, 'uSpineZ'),
      uStackZ: gl.getUniformLocation(pageProg, 'uStackZ'),
      uLeftStackZ: gl.getUniformLocation(pageProg, 'uLeftStackZ'),
      uPageW: gl.getUniformLocation(pageProg, 'uPageW'),
      uPageH: gl.getUniformLocation(pageProg, 'uPageH'),
      uCurlBiasY: gl.getUniformLocation(pageProg, 'uCurlBiasY'),
      uSeed: gl.getUniformLocation(pageProg, 'uSeed'),
      uArchScale: gl.getUniformLocation(pageProg, 'uArchScale'),
      uChunkOffset: gl.getUniformLocation(pageProg, 'uChunkOffset'),
      uFrontTex: gl.getUniformLocation(pageProg, 'uFrontTex'),
      uBackTex: gl.getUniformLocation(pageProg, 'uBackTex'),
      uTurnShadow: gl.getUniformLocation(pageProg, 'uTurnShadow'),
      uTurnSide: gl.getUniformLocation(pageProg, 'uTurnSide'),
    };

    const sLoc = {
      aPos: gl.getAttribLocation(solidProg, 'aPos'),
      aNorm: gl.getAttribLocation(solidProg, 'aNorm'),
      aUV: gl.getAttribLocation(solidProg, 'aUV'),
      aStripe: gl.getAttribLocation(solidProg, 'aStripe'),
      uMVP: gl.getUniformLocation(solidProg, 'uMVP'),
      uModel: gl.getUniformLocation(solidProg, 'uModel'),
      uTex: gl.getUniformLocation(solidProg, 'uTex'),
      uUseTex: gl.getUniformLocation(solidProg, 'uUseTex'),
      uColor: gl.getUniformLocation(solidProg, 'uColor'),
      uIsPaperEdge: gl.getUniformLocation(solidProg, 'uIsPaperEdge'),
      uIsShadow: gl.getUniformLocation(solidProg, 'uIsShadow'),
    };

    const resizeCanvas = () => {
      // Cap DPR at 1.5 for rock-solid 60fps GPU fill rate on Retina displays
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const identityMat4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

    const drawSolidGeometry = (
      mvp: Float32Array,
      data: number[],
      color: [number, number, number],
      isPaperEdge: number,
      isShadow: number,
      tex: WebGLTexture | null = null,
      texMode = 1,
      modelMat: Float32Array = identityMat4,
    ) => {
      if (data.length === 0) return;
      gl.useProgram(solidProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, solidVBO);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);

      const stride = 9 * 4;
      gl.enableVertexAttribArray(sLoc.aPos);
      gl.vertexAttribPointer(sLoc.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(sLoc.aNorm);
      gl.vertexAttribPointer(sLoc.aNorm, 3, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(sLoc.aUV);
      gl.vertexAttribPointer(sLoc.aUV, 2, gl.FLOAT, false, stride, 6 * 4);
      gl.enableVertexAttribArray(sLoc.aStripe);
      gl.vertexAttribPointer(sLoc.aStripe, 1, gl.FLOAT, false, stride, 8 * 4);

      gl.uniformMatrix4fv(sLoc.uMVP, false, mvp);
      gl.uniformMatrix4fv(sLoc.uModel, false, modelMat);
      gl.uniform3f(sLoc.uColor, color[0], color[1], color[2]);
      gl.uniform1f(sLoc.uIsPaperEdge, isPaperEdge);
      gl.uniform1f(sLoc.uIsShadow, isShadow);
      if (tex) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(sLoc.uTex, 0);
        gl.uniform1f(sLoc.uUseTex, texMode);
      } else {
        gl.uniform1f(sLoc.uUseTex, 0);
      }

      gl.drawArrays(gl.TRIANGLES, 0, data.length / 9);
    };

    const renderFrame = (now: number) => {
      rafRef.current = null;
      const st = stateRef.current;

      let needsNextFrame = false;

      // 0) Advance rigid hardcover opening/closing/spine flip animations if active
      let coverAnimT = 0;
      if (st.coverAnim) {
        const ca = st.coverAnim;
        coverAnimT = Math.min(1, Math.max(0, (now - ca.startTime) / Math.max(1, ca.durationMs)));
        if (coverAnimT >= 1) {
          st.coverMode =
            ca.kind === 'openFront' || ca.kind === 'openBack'
              ? 'open'
              : ca.kind === 'closeBack' || (ca.kind === 'flipSpine' && Math.abs(ca.toYaw - Math.PI) < 0.1)
                ? 'back'
                : 'front';
          st.spread = ca.spreadIdx;
          st.coverAnim = null;
          setCoverModeUi(st.coverMode);
          setCurrentSpread(st.spread);
        } else {
          needsNextFrame = true;
        }
      }

      // 1) Launch any pending overlapping leaves at their staggered interval
      while (st.pendingQueue.length > 0 && now >= st.nextLaunchAt) {
        const nextSpec = st.pendingQueue.shift();
        if (nextSpec) {
          launchLeaf(nextSpec, now);
        }
        st.nextLaunchAt += st.staggerMs;
      }

      // 2) Advance every flying leaf simultaneously
      const stillFlying: FlyingLeaf[] = [];
      for (const leaf of st.flyingLeaves) {
        if (st.scrubbing && leaf === st.flyingLeaves[0]) {
          leaf.progress += (leaf.targetProgress - leaf.progress) * 0.34;
          stillFlying.push(leaf);
          if (Math.abs(leaf.targetProgress - leaf.progress) > 0.0005) {
            needsNextFrame = true;
          }
          continue;
        }

        if (leaf.isEaseLerp) {
          const lerp = leaf.isAutoTurn ? 0.052 : 0.13;
          leaf.progress += (leaf.targetProgress - leaf.progress) * lerp;

          if (Math.abs(leaf.targetProgress - leaf.progress) < 0.0004) {
            const committed =
              (leaf.dir === 1 && leaf.targetProgress > 0.5) ||
              (leaf.dir === -1 && leaf.targetProgress < 0.5);
            if (committed) {
              st.spread = leaf.dir === 1 ? leaf.sheetIdx + 1 : leaf.sheetIdx;
            }
            setCurrentSpread(st.spread);
            ensureTexturesRef.current(st.spread);
          } else {
            stillFlying.push(leaf);
            needsNextFrame = true;
          }
        } else {
          const rawT = Math.min(1, Math.max(0, (now - leaf.startTime) / Math.max(1, leaf.durationMs)));
          const eased = easeInOutCubic(rawT);
          leaf.progress = leaf.startProgress + (leaf.targetProgress - leaf.startProgress) * eased;

          if (rawT >= 1) {
            st.spread = leaf.dir === 1 ? leaf.sheetIdx + 1 : leaf.sheetIdx;
            setCurrentSpread(st.spread);
            ensureTexturesRef.current(st.spread);
          } else {
            stillFlying.push(leaf);
            needsNextFrame = true;
          }
        }
      }
      st.flyingLeaves = stillFlying;

      if (st.pendingQueue.length > 0) {
        needsNextFrame = true;
      } else if (st.flyingLeaves.length === 0 && st.pendingReturnGoal !== null) {
        const retGoal = st.pendingReturnGoal;
        st.pendingReturnGoal = null;
        if (retGoal !== st.spread) {
          enqueueCascade(st.spread, retGoal, -0.14);
          needsNextFrame = true;
        }
      }

      // 3) Smoothly lerp gentle mouse-position 3D tilt
      const tiltLerp = 0.14;
      st.rotX += (st.targetRotX - st.rotX) * tiltLerp;
      st.rotY += (st.targetRotY - st.rotY) * tiltLerp;

      if (
        Math.abs(st.targetRotX - st.rotX) > 0.0005 ||
        Math.abs(st.targetRotY - st.rotY) > 0.0005
      ) {
        needsNextFrame = true;
      } else {
        st.rotX = st.targetRotX;
        st.rotY = st.targetRotY;
      }

      resizeCanvas();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      const aspect = canvas.width / Math.max(1, canvas.height);
      const fovRad = 2 * Math.atan(Math.tan((15 * Math.PI) / 180) * (1.44 / viewportAspect));
      const proj = mat4Perspective(fovRad, aspect, 0.1, 20.0);
      const view = mat4Translate(0, 0, -2.92);
      const tiltM = mat4Multiply(mat4RotateX(st.rotX), mat4RotateY(st.rotY));

      const boardColor: [number, number, number] = cover?.boardColor ?? [0.29, 0.24, 0.19];
      const paperEdgeColor: [number, number, number] = cover?.paperEdgeColor ?? [0.89, 0.85, 0.76];
      const isBrochure = cover?.binding === 'brochure';
      const overhang = isBrochure ? 0.0 : 0.012;
      const boardThick = isBrochure ? 0.0025 : 0.013;
      const halfH = pageH * 0.5;
      const coverBottom = isBrochure ? -0.003 : -0.016;
      const coverTop = isBrochure ? -0.0005 : -0.002;
      const baseOpenThick = isBrochure ? 0.0025 : 0.010;
      const hasPageNumbers = spreads.some((s) => s.pageNumber !== undefined);
      const maxPageSpan = hasPageNumbers
        ? Math.max(
            2,
            (spreads[spreads.length - 1]?.pageNumber ?? 280) - (spreads[0]?.pageNumber ?? 16),
          )
        : Math.max(1, spreads.length - 1);
      const openSpanZ = isBrochure
        ? 0.008
        : cover
          ? hasPageNumbers || spreads.length >= 80
            ? 0.056
            : 0.032
          : 0.032;
      const closedBlockThick = isBrochure
        ? baseOpenThick + openSpanZ - coverTop
        : openSpanZ + 0.012;
      const frontGap = isBrochure ? 0.001 : 0.003;
      const spineThick = isBrochure ? 0.0028 : 0.008;
      const spineZ = isBrochure ? 0.0012 : 0.005;

      const updateShadow = (openFrac: number) => {
        if (shadowRef.current) {
          const sx = (0.56 + 0.44 * openFrac).toFixed(3);
          shadowRef.current.style.transform = `translate3d(0, 12px, 0) scaleX(${sx})`;
        }
      };

      const drawCanonicalClosedBook = (yawRad: number) => {
        updateShadow(0);
        // Exact SAME geometry & Z coordinates as openFront(u=0) and closeBack(u=1) -> ZERO jump, ZERO width change!
        const curStackH = coverTop + closedBlockThick;
        const frontZ0 = curStackH + frontGap;
        const closedMidZ = (coverBottom + frontZ0 + boardThick) * 0.5;
        const closedModel = mat4Multiply(
          mat4RotateX(st.rotX * 1.4),
          mat4RotateY(st.rotY * 1.6 + yawRad),
        );
        const pivotToOrigin = mat4Translate(0, 0, -closedMidZ);
        const pivotBack = mat4Translate(0, 0, closedMidZ);
        const closedMvp = mat4Multiply(
          proj,
          mat4Multiply(view, mat4Multiply(pivotBack, mat4Multiply(closedModel, pivotToOrigin))),
        );
        const halfW = PAGE_W * 0.5;

        // Back cover board (-Z): x in [-halfW, +(halfW+overhang)] — matches swingArr width EXACTLY!
        const backArr: number[] = [];
        appendBox(
          backArr,
          -halfW,
          halfW + overhang,
          -(halfH + overhang),
          halfH + overhang,
          coverBottom,
          coverTop,
          { minusZ: Boolean(coverBackTex) },
        );
        drawSolidGeometry(closedMvp, backArr, boardColor, 0, 0, null, 1, closedModel);
        if (coverBackTex) {
          const bf: number[] = [];
          pushSolidQuadUV(
            bf,
            [halfW + overhang, -(halfH + overhang), coverBottom],
            [-halfW, -(halfH + overhang), coverBottom],
            [-halfW, halfH + overhang, coverBottom],
            [halfW + overhang, halfH + overhang, coverBottom],
            [0, 0, -1],
            [
              [0, 1],
              [1, 1],
              [1, 0],
              [0, 0],
            ],
          );
          drawSolidGeometry(closedMvp, bf, boardColor, 0, 0, coverBackTex, 1, closedModel);
        }

        // Recessed layered white/cream page block inside hardcover overhang
        const blkArr: number[] = [];
        appendBox(
          blkArr,
          -halfW + 0.002,
          halfW - 0.004,
          -(halfH - 0.003),
          halfH - 0.003,
          coverTop,
          curStackH,
        );
        drawSolidGeometry(closedMvp, blkArr, paperEdgeColor, 1, 0, null, 1, closedModel);

        // Front cover board (+Z): exact same [x, y, z] as openFront(u=0)!
        const frontArr: number[] = [];
        appendBox(
          frontArr,
          -halfW,
          halfW + overhang,
          -(halfH + overhang),
          halfH + overhang,
          frontZ0,
          frontZ0 + boardThick,
          { plusZ: Boolean(coverFrontTex) },
        );
        drawSolidGeometry(closedMvp, frontArr, boardColor, 0, 0, null, 1, closedModel);
        if (coverFrontTex) {
          const ff: number[] = [];
          pushSolidQuadUV(
            ff,
            [-halfW, -(halfH + overhang), frontZ0 + boardThick],
            [halfW + overhang, -(halfH + overhang), frontZ0 + boardThick],
            [halfW + overhang, halfH + overhang, frontZ0 + boardThick],
            [-halfW, halfH + overhang, frontZ0 + boardThick],
            [0, 0, 1],
          );
          drawSolidGeometry(closedMvp, ff, boardColor, 0, 0, coverFrontTex, 1, closedModel);
        }

        // Spine cap STRICTLY to the left of boards (x in [-halfW - spineThick, -halfW] -> ZERO overlap/flicker!)
        const spineRight = -halfW;
        const spineLeft = spineRight - spineThick;
        const spArr: number[] = [];
        appendBox(
          spArr,
          spineLeft,
          spineRight,
          -(halfH + overhang),
          halfH + overhang,
          coverBottom,
          frontZ0 + boardThick,
          { minusX: Boolean(coverSpineTex) },
        );
        drawSolidGeometry(closedMvp, spArr, boardColor, 0, 0, null, 1, closedModel);
        if (coverSpineTex) {
          const sf: number[] = [];
          pushSolidQuadUV(
            sf,
            [spineLeft, -(halfH + overhang), coverBottom],
            [spineLeft, -(halfH + overhang), frontZ0 + boardThick],
            [spineLeft, halfH + overhang, frontZ0 + boardThick],
            [spineLeft, halfH + overhang, coverBottom],
            [-1, 0, 0],
            [
              [0, 1],
              [1, 1],
              [1, 0],
              [0, 0],
            ],
          );
          drawSolidGeometry(closedMvp, sf, boardColor, 0, 0, coverSpineTex, 1, closedModel);
        }
      };

      // Handle closed book states ('front', 'back', 'flipSpine')
      if (cover && !st.coverAnim && (st.coverMode === 'front' || st.coverMode === 'back')) {
        drawCanonicalClosedBook(st.coverMode === 'back' ? Math.PI : 0);
        if (needsNextFrame) rafRef.current = requestAnimationFrame(renderFrame);
        return;
      }

      if (cover && st.coverAnim?.kind === 'flipSpine') {
        const ca = st.coverAnim;
        const yaw = ca.fromYaw + (ca.toYaw - ca.fromYaw) * easeInOutSine(coverAnimT);
        drawCanonicalClosedBook(yaw);
        if (needsNextFrame) rafRef.current = requestAnimationFrame(renderFrame);
        return;
      }

      // Handle hinged cover opening/closing ('openFront' / 'closeFront' / 'closeBack' / 'openBack')
      if (cover && st.coverAnim) {
        const ca = st.coverAnim;
        const easedT = easeInOutCubic(coverAnimT);
        const isFrontSeq = ca.kind === 'openFront' || ca.kind === 'closeFront';
        const smooth01 = (a: number, b: number, x: number) => {
          const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
          return t * t * (3 - 2 * t);
        };

        if (isFrontSeq) {
          const u = ca.kind === 'openFront' ? easedT : 1 - easedT; // 0 = closed front centered, 1 = open
          updateShadow(u);
          const centerX = -PAGE_W * 0.5 * (1 - u);
          const restPose = mat4Multiply(
            mat4RotateX(st.rotX * (1 + 0.4 * (1 - u))),
            mat4RotateY(st.rotY * (1 + 0.6 * (1 - u))),
          );
          const baseMvp = mat4Multiply(proj, mat4Multiply(view, mat4Multiply(restPose, mat4Translate(centerX, 0, 0))));
          const spreadTex = getTexture(ca.spreadIdx);
          // Stack top Z matches open rightThick EXACTLY (coverTop + closedBlockThick === 0.010 + openSpanZ) -> zero height jump!
          const curStackH = coverTop + closedBlockThick;

          // Right resting board + stack (x starts at 0.18 matching open stackVerts -> NEVER pokes through spine gutter!)
          const rightArr: number[] = [];
          appendBox(rightArr, 0, PAGE_W + overhang, -(halfH + overhang), halfH + overhang, coverBottom, coverTop);
          drawSolidGeometry(baseMvp, rightArr, boardColor, 0, 0, null, 1, restPose);

          const rightBlk: number[] = [];
          appendBox(rightBlk, 0.18, PAGE_W - 0.004, -(halfH - 0.003), halfH - 0.003, coverTop, curStackH - 0.001);
          drawSolidGeometry(baseMvp, rightBlk, paperEdgeColor, 1, 0, null, 1, restPose);

          // Non-overlapping spine strip strictly at x < 0 while closed, smoothly shrinking as cover opens
          const spZTop = coverTop + (curStackH + boardThick - coverTop) * (1 - smooth01(0.15, 0.9, u));
          if (spZTop > coverBottom + 0.004) {
            const spRight = -0.001;
            const spLeft = spRight - spineThick;
            const spArr: number[] = [];
            appendBox(spArr, spLeft, spRight, -(halfH + overhang), halfH + overhang, coverBottom, spZTop, {
              minusX: Boolean(coverSpineTex),
            });
            drawSolidGeometry(baseMvp, spArr, boardColor, 0, 0);
            if (coverSpineTex && spZTop > coverBottom + 0.01) {
              const sf: number[] = [];
              pushSolidQuadUV(
                sf,
                [spLeft, -(halfH + overhang), coverBottom],
                [spLeft, -(halfH + overhang), spZTop],
                [spLeft, halfH + overhang, spZTop],
                [spLeft, halfH + overhang, coverBottom],
                [-1, 0, 0],
                [
                  [0, 1],
                  [1, 1],
                  [1, 0],
                  [0, 0],
                ],
              );
              drawSolidGeometry(baseMvp, sf, boardColor, 0, 0, coverSpineTex);
            }
          }

          // Right resting page: flat under closed cover (uArchScale=0 -> ZERO poking!), smoothly arching open
          const archScale = smooth01(0.32, 1.0, u);
          gl.useProgram(pageProg);
          gl.bindBuffer(gl.ARRAY_BUFFER, gridVBO);
          gl.enableVertexAttribArray(pLoc.aUV);
          gl.vertexAttribPointer(pLoc.aUV, 2, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIBO);
          gl.uniformMatrix4fv(pLoc.uMVP, false, baseMvp);
          gl.uniform1f(pLoc.uPageW, PAGE_W);
          gl.uniform1f(pLoc.uPageH, pageH);
          gl.uniform1f(pLoc.uSpineZ, spineZ);
          gl.uniform1f(pLoc.uTurnShadow, Math.sin(u * Math.PI) * 0.55);
          gl.uniform1f(pLoc.uTurnSide, 0.25);
          gl.uniform1f(pLoc.uArchScale, archScale);
          gl.uniform1f(pLoc.uChunkOffset, 0);
          gl.uniform1i(pLoc.uFrontTex, 0);
          gl.uniform1i(pLoc.uBackTex, 1);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, spreadTex);
          gl.uniform1f(pLoc.uMode, 1);
          gl.uniform1f(pLoc.uCurlBiasY, 0);
          gl.uniform1f(pLoc.uStackZ, curStackH + 0.001);
          gl.uniform1f(pLoc.uLeftStackZ, baseOpenThick + 0.001);
          gl.uniform1f(pLoc.uProgress, 0);
          gl.uniform1f(pLoc.uSeed, ca.spreadIdx * 1.9 + 0.7);
          gl.drawElements(gl.TRIANGLES, grid.indices.length, gl.UNSIGNED_SHORT, 0);

          // Swinging Front Cover Board around spine hinge x=0 (0 -> PI); inner face is plain boardColor (ZERO color jump!)
          const zPivot = curStackH + frontGap + (coverTop - (curStackH + frontGap)) * smooth01(0.28, 0.96, u);
          const theta = u * Math.PI;
          const hingeModel = mat4Multiply(restPose, mat4RotateY(-theta));
          const hingeMvp = mat4Multiply(
            baseMvp,
            mat4Multiply(mat4Translate(0, 0, zPivot), mat4RotateY(-theta)),
          );
          const swingArr: number[] = [];
          appendBox(
            swingArr,
            0,
            PAGE_W + overhang,
            -(halfH + overhang),
            halfH + overhang,
            0,
            boardThick,
            { plusZ: Boolean(coverFrontTex) },
          );
          drawSolidGeometry(hingeMvp, swingArr, boardColor, 0, 0, null, 1, hingeModel);

          if (coverFrontTex) {
            const fQuad: number[] = [];
            pushSolidQuadUV(
              fQuad,
              [0, -(halfH + overhang), boardThick],
              [PAGE_W + overhang, -(halfH + overhang), boardThick],
              [PAGE_W + overhang, halfH + overhang, boardThick],
              [0, halfH + overhang, boardThick],
              [0, 0, 1],
            );
            drawSolidGeometry(hingeMvp, fQuad, boardColor, 0, 0, coverFrontTex, 1, hingeModel);
          }

          // Left spread page rides smoothly with the opening cover via PAGE_VERT (exact arch & gutterAO at u=1 -> ZERO pop!)
          if (u > 0.48) {
            gl.useProgram(pageProg);
            gl.bindBuffer(gl.ARRAY_BUFFER, gridVBO);
            gl.enableVertexAttribArray(pLoc.aUV);
            gl.vertexAttribPointer(pLoc.aUV, 2, gl.FLOAT, false, 0, 0);
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIBO);
            gl.uniformMatrix4fv(pLoc.uMVP, false, baseMvp);
            gl.uniform1f(pLoc.uPageW, PAGE_W);
            gl.uniform1f(pLoc.uPageH, pageH);
            gl.uniform1f(pLoc.uSpineZ, spineZ);
            gl.uniform1f(pLoc.uTurnShadow, 0);
            gl.uniform1f(pLoc.uTurnSide, 0.5);
            gl.uniform1f(pLoc.uArchScale, smooth01(0.55, 1.0, u));
            gl.uniform1f(pLoc.uChunkOffset, -0.0002);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, spreadTex);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, spreadTex);
            gl.uniform1f(pLoc.uMode, 2);
            gl.uniform1f(pLoc.uCurlBiasY, 0);
            gl.uniform1f(pLoc.uStackZ, curStackH + 0.001);
            gl.uniform1f(pLoc.uLeftStackZ, baseOpenThick + 0.0015);
            gl.uniform1f(pLoc.uProgress, u);
            gl.uniform1f(pLoc.uSeed, ca.spreadIdx * 1.9 + 0.7);
            gl.drawElements(gl.TRIANGLES, grid.indices.length, gl.UNSIGNED_SHORT, 0);
          }
        } else {
          // 'closeBack' (0->1) or 'openBack' (1->0): right stack + back cover swings onto [-PAGE_W, 0]
          const u = ca.kind === 'closeBack' ? easedT : 1 - easedT;
          updateShadow(1 - u);
          const centerX = PAGE_W * 0.5 * u;
          const restPose = mat4Multiply(
            mat4RotateX(st.rotX * (1 + 0.4 * u)),
            mat4RotateY(st.rotY * (1 + 0.6 * u)),
          );
          const baseMvp = mat4Multiply(proj, mat4Multiply(view, mat4Multiply(restPose, mat4Translate(centerX, 0, 0))));
          const spreadTex = getTexture(ca.spreadIdx);
          const leftH = closedBlockThick * 0.85;
          const rightH = closedBlockThick * 0.15;

          // Left stationary cover + left stack (ends at -0.18 matching open stackVerts -> zero spine gutter poke!)
          const leftArr: number[] = [];
          appendBox(leftArr, -(PAGE_W + overhang), 0, -(halfH + overhang), halfH + overhang, coverBottom, coverTop);
          drawSolidGeometry(baseMvp, leftArr, boardColor, 0, 0, null, 1, restPose);

          const leftBlk: number[] = [];
          appendBox(leftBlk, -(PAGE_W - 0.004), -0.18, -(halfH - 0.003), halfH - 0.003, coverTop, coverTop + leftH);
          drawSolidGeometry(baseMvp, leftBlk, paperEdgeColor, 1, 0, null, 1, restPose);

          // Left resting page flattens smoothly as back cover closes over it (zero poking!)
          const archScale = 1 - smooth01(0.0, 0.68, u);
          gl.useProgram(pageProg);
          gl.bindBuffer(gl.ARRAY_BUFFER, gridVBO);
          gl.enableVertexAttribArray(pLoc.aUV);
          gl.vertexAttribPointer(pLoc.aUV, 2, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIBO);
          gl.uniformMatrix4fv(pLoc.uMVP, false, baseMvp);
          gl.uniform1f(pLoc.uPageW, PAGE_W);
          gl.uniform1f(pLoc.uPageH, pageH);
          gl.uniform1f(pLoc.uSpineZ, spineZ);
          gl.uniform1f(pLoc.uTurnShadow, Math.sin(u * Math.PI) * 0.55);
          gl.uniform1f(pLoc.uTurnSide, 0.75);
          gl.uniform1f(pLoc.uArchScale, archScale);
          gl.uniform1f(pLoc.uChunkOffset, 0);
          gl.uniform1i(pLoc.uFrontTex, 0);
          gl.uniform1i(pLoc.uBackTex, 1);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, spreadTex);
          gl.uniform1f(pLoc.uMode, 0);
          gl.uniform1f(pLoc.uCurlBiasY, 0);
          gl.uniform1f(pLoc.uStackZ, coverTop + leftH + 0.001);
          gl.uniform1f(pLoc.uLeftStackZ, coverTop + leftH + 0.001);
          gl.uniform1f(pLoc.uProgress, 0);
          gl.uniform1f(pLoc.uSeed, ca.spreadIdx * 1.9 + 0.7);
          gl.drawElements(gl.TRIANGLES, grid.indices.length, gl.UNSIGNED_SHORT, 0);

          // Swinging right stack + Back Hardcover Board around spine x=0
          const closedTopStackZ = coverTop + closedBlockThick + frontGap;
          const zPivot = coverTop + (closedTopStackZ - coverTop) * smooth01(0.22, 0.92, u);
          const theta = u * Math.PI;
          const hingeModel = mat4Multiply(restPose, mat4RotateY(-theta));
          const hingeMvp = mat4Multiply(
            baseMvp,
            mat4Multiply(mat4Translate(0, 0, zPivot), mat4RotateY(-theta)),
          );

          const rBoard: number[] = [];
          appendBox(rBoard, 0, PAGE_W + overhang, -(halfH + overhang), halfH + overhang, -boardThick, 0, {
            minusZ: Boolean(coverBackTex),
          });
          drawSolidGeometry(hingeMvp, rBoard, boardColor, 0, 0, null, 1, hingeModel);
          if (coverBackTex) {
            const bQuad: number[] = [];
            pushSolidQuadUV(
              bQuad,
              [PAGE_W + overhang, -(halfH + overhang), -boardThick],
              [0, -(halfH + overhang), -boardThick],
              [0, halfH + overhang, -boardThick],
              [PAGE_W + overhang, halfH + overhang, -boardThick],
              [0, 0, -1],
              [
                [0, 1],
                [1, 1],
                [1, 0],
                [0, 0],
              ],
            );
            drawSolidGeometry(hingeMvp, bQuad, boardColor, 0, 0, coverBackTex, 1, hingeModel);
          }

          const rBlk: number[] = [];
          appendBox(rBlk, 0.004, PAGE_W - 0.004, -(halfH - 0.003), halfH - 0.003, 0, rightH);
          drawSolidGeometry(hingeMvp, rBlk, paperEdgeColor, 1, 0, null, 1, hingeModel);

          const rPageQ: number[] = [];
          pushSolidQuadUV(
            rPageQ,
            [0, -halfH, rightH + 0.001],
            [PAGE_W, -halfH, rightH + 0.001],
            [PAGE_W, halfH, rightH + 0.001],
            [0, halfH, rightH + 0.001],
            [0, 0, 1],
            [
              [0.5, 1],
              [1, 1],
              [1, 0],
              [0.5, 0],
            ],
          );
          drawSolidGeometry(hingeMvp, rPageQ, [1, 1, 1], 0, 0, spreadTex, 2, hingeModel);
        }

        if (needsNextFrame) rafRef.current = requestAnimationFrame(renderFrame);
        return;
      }

      updateShadow(1);
      const model = tiltM;
      const mvp = mat4Multiply(proj, mat4Multiply(view, model));

      // Compute effective visual spread across all flying leaves for smooth stack thickness
      let effectiveSpread = st.spread;
      if (st.flyingLeaves.length > 0) {
        let sum = 0;
        for (const l of st.flyingLeaves) {
          sum += l.sheetIdx + l.progress;
        }
        effectiveSpread = sum / st.flyingLeaves.length;
      }

      const totalSpanZ = openSpanZ;
      const getPageFrac = (idxFloat: number) => {
        if (!hasPageNumbers) {
          return spreads.length > 1 ? idxFloat / (spreads.length - 1) : 0.5;
        }
        const lo = Math.max(0, Math.min(spreads.length - 1, Math.floor(idxFloat)));
        const hi = Math.max(0, Math.min(spreads.length - 1, Math.ceil(idxFloat)));
        const t = idxFloat - lo;
        const pLo = spreads[lo]?.pageNumber ?? lo * 2;
        const pHi = spreads[hi]?.pageNumber ?? hi * 2;
        const pCur = pLo + (pHi - pLo) * t;
        const pStart = spreads[0]?.pageNumber ?? 0;
        return Math.max(0, Math.min(1, (pCur - pStart) / maxPageSpan));
      };
      const frac = getPageFrac(effectiveSpread);
      const leftThick = baseOpenThick + totalSpanZ * frac;
      const rightThick = baseOpenThick + totalSpanZ * (1 - frac);

      const sheetLeftZ = (sheetIdx: number) => leftThick + 0.001 + (sheetIdx + 1) * 0.0005;
      const sheetRightZ = (sheetIdx: number) =>
        rightThick + 0.001 + (spreads.length - sheetIdx) * 0.0005;

      // Hard cover boards
      const coverVerts: number[] = [];
      appendBox(
        coverVerts,
        -(PAGE_W + overhang),
        PAGE_W + overhang,
        -(pageH * 0.5 + overhang),
        pageH * 0.5 + overhang,
        coverBottom,
        coverTop,
      );
      drawSolidGeometry(mvp, coverVerts, boardColor, 0, 0);

      // Layered paper-block stacks tucked cleanly inside the page deckle inset
      const stackVerts: number[] = [];
      appendBox(
        stackVerts,
        -(PAGE_W - 0.0045),
        -0.18,
        -(pageH * 0.5 - 0.0035),
        pageH * 0.5 - 0.0035,
        coverTop,
        Math.max(coverTop + 0.002, leftThick - 0.001),
      );
      appendBox(
        stackVerts,
        0.18,
        PAGE_W - 0.0045,
        -(pageH * 0.5 - 0.0035),
        pageH * 0.5 - 0.0035,
        coverTop,
        Math.max(coverTop + 0.002, rightThick - 0.001),
      );
      drawSolidGeometry(mvp, stackVerts, paperEdgeColor, 1, 0);

      // Determine visible left/right resting spreads beneath all active flying leaves
      let leftTexIdx = st.spread;
      let rightTexIdx = st.spread;
      if (st.flyingLeaves.length > 0) {
        let minSheet = st.flyingLeaves[0].sheetIdx;
        let maxSheet = st.flyingLeaves[0].sheetIdx;
        for (const l of st.flyingLeaves) {
          if (l.sheetIdx < minSheet) minSheet = l.sheetIdx;
          if (l.sheetIdx > maxSheet) maxSheet = l.sheetIdx;
        }
        leftTexIdx = minSheet;
        rightTexIdx = maxSheet + 1;
      }

      // Combined soft shadow cast by all flying leaves onto the resting pages
      let turnShadow = 0;
      let turnSideSum = 0;
      let weightSum = 0;
      for (const l of st.flyingLeaves) {
        const s = Math.sin(l.progress * Math.PI);
        turnShadow = Math.min(1, turnShadow + s * 0.65);
        turnSideSum += l.progress * s;
        weightSum += s;
      }
      const turnSide = weightSum > 0.001 ? turnSideSum / weightSum : 0.5;

      gl.useProgram(pageProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, gridVBO);
      gl.enableVertexAttribArray(pLoc.aUV);
      gl.vertexAttribPointer(pLoc.aUV, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIBO);

      gl.uniformMatrix4fv(pLoc.uMVP, false, mvp);
      gl.uniform1f(pLoc.uPageW, PAGE_W);
      gl.uniform1f(pLoc.uPageH, pageH);
      gl.uniform1f(pLoc.uSpineZ, spineZ);
      gl.uniform1f(pLoc.uTurnShadow, turnShadow);
      gl.uniform1f(pLoc.uTurnSide, turnSide);
      gl.uniform1f(pLoc.uArchScale, 1.0);
      gl.uniform1f(pLoc.uChunkOffset, 0.0);
      gl.uniform1i(pLoc.uFrontTex, 0);
      gl.uniform1i(pLoc.uBackTex, 1);

      // Left resting page (back of sheet leftTexIdx - 1)
      const leftSheetIdx = Math.max(0, leftTexIdx - 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, getTexture(leftTexIdx));
      gl.uniform1f(pLoc.uMode, 0);
      gl.uniform1f(pLoc.uCurlBiasY, 0);
      gl.uniform1f(pLoc.uStackZ, sheetLeftZ(leftSheetIdx));
      gl.uniform1f(pLoc.uLeftStackZ, sheetLeftZ(leftSheetIdx));
      gl.uniform1f(pLoc.uProgress, 0);
      gl.uniform1f(pLoc.uSeed, leftSheetIdx * 1.9 + 0.7);
      gl.drawElements(gl.TRIANGLES, grid.indices.length, gl.UNSIGNED_SHORT, 0);

      // Right resting page (front of sheet rightTexIdx)
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, getTexture(rightTexIdx));
      gl.uniform1f(pLoc.uMode, 1);
      gl.uniform1f(pLoc.uCurlBiasY, 0);
      gl.uniform1f(pLoc.uStackZ, sheetRightZ(rightTexIdx));
      gl.uniform1f(pLoc.uLeftStackZ, sheetLeftZ(Math.max(0, rightTexIdx - 1)));
      gl.uniform1f(pLoc.uProgress, 0);
      gl.uniform1f(pLoc.uSeed, rightTexIdx * 1.9 + 0.7);
      gl.drawElements(gl.TRIANGLES, grid.indices.length, gl.UNSIGNED_SHORT, 0);

      // Helper matching PAGE_VERT evalPagePos so thick turning page-chunks get a watertight curved layered paper edge!
      const evalChunkPt = (
        u: number,
        v: number,
        p: number,
        rZ: number,
        lZ: number,
        biasY: number,
        halfChunk: number,
      ): [number, number, number] => {
        const y = (v - 0.5) * pageH;
        const sm = (a: number, b: number, x: number) => {
          const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
          return t * t * (3 - 2 * t);
        };
        const spineRise = sm(0, 0.22, u);
        const arch = 0.036 * Math.sin(u * Math.PI) * sm(0, 0.18, u);
        const bend = Math.sin(p * Math.PI);
        const stiff = 1.0 - Math.min(0.55, halfChunk * 32.0);
        const cornerTilt = (v - 0.5 - biasY * 0.85) * 0.22 * u * stiff;
        const lag = bend * (0.48 * stiff * Math.pow(Math.max(u, 0.0001), 1.32) - cornerTilt);
        const theta = Math.max(0, Math.min(Math.PI, p * Math.PI - lag));
        const r = u * PAGE_W;
        const x = Math.cos(theta) * r;
        const targetStackZ = rZ + (lZ - rZ) * p;
        const baseZ = spineZ + (targetStackZ - spineZ) * spineRise + 0.0022 * bend;
        const restArch = arch * (1 - 0.68 * bend);
        const liftZ = Math.sin(theta) * r + bend * 0.052 * stiff * Math.sin(u * Math.PI);
        return [x, y, baseZ + restArch + liftZ];
      };

      // Draw all simultaneously flying soft-paper leaves (or thick solid page-chunks when pageGap > 2!)
      for (const leaf of st.flyingLeaves) {
        const frontTexIdx = leaf.sheetIdx;
        const backTexIdx = leaf.sheetIdx + 1;
        const pFront = spreads[frontTexIdx]?.pageNumber;
        const pBack = spreads[backTexIdx]?.pageNumber;
        const pageGap =
          pFront !== undefined && pBack !== undefined ? Math.abs(pBack - pFront) : 2;
        const chunkThick =
          pageGap > 2
            ? Math.max(0.028, Math.min(0.064, (pageGap / maxPageSpan) * totalSpanZ * 2.4))
            : 0;

        const rZ = sheetRightZ(leaf.sheetIdx);
        const lZ = sheetLeftZ(leaf.sheetIdx);

        gl.useProgram(pageProg);
        gl.bindBuffer(gl.ARRAY_BUFFER, gridVBO);
        gl.enableVertexAttribArray(pLoc.aUV);
        gl.vertexAttribPointer(pLoc.aUV, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIBO);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, getTexture(frontTexIdx));
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, getTexture(backTexIdx));
        gl.uniform1f(pLoc.uMode, 2);
        gl.uniform1f(pLoc.uCurlBiasY, leaf.curlBiasY);
        gl.uniform1f(pLoc.uStackZ, rZ);
        gl.uniform1f(pLoc.uLeftStackZ, lZ);
        gl.uniform1f(pLoc.uProgress, leaf.progress);
        gl.uniform1f(pLoc.uSeed, leaf.sheetIdx * 1.9 + 0.7);

        if (chunkThick <= 0.0005) {
          gl.uniform1f(pLoc.uChunkOffset, 0);
          gl.drawElements(gl.TRIANGLES, grid.indices.length, gl.UNSIGNED_SHORT, 0);
        } else {
          const halfC = chunkThick * 0.5;
          // Fanned multi-page staircase lag: back of chunk lags slightly behind front so thick layered paper edge fans out prominently!
          const fanLag = Math.min(0.065, chunkThick * 1.15) * Math.sin(leaf.progress * Math.PI);
          const frontP = leaf.progress;
          const backP = Math.max(0, leaf.progress - fanLag);

          // 1) Front face of thick turning page-chunk
          gl.uniform1f(pLoc.uProgress, frontP);
          gl.uniform1f(pLoc.uChunkOffset, halfC);
          gl.drawElements(gl.TRIANGLES, grid.indices.length, gl.UNSIGNED_SHORT, 0);
          // 2) Back face of thick turning page-chunk
          gl.uniform1f(pLoc.uProgress, backP);
          gl.uniform1f(pLoc.uChunkOffset, -halfC);
          gl.drawElements(gl.TRIANGLES, grid.indices.length, gl.UNSIGNED_SHORT, 0);
          gl.uniform1f(pLoc.uChunkOffset, 0);

          // 3) Curved watertight fanned striated paper-block edge along outer, top, and bottom of the turning chunk
          const edgeArr: number[] = [];
          const getPtEdge = (u: number, v: number) => {
            const evalSurf = (prog: number, offsetSign: 1 | -1) => {
              const p0 = evalChunkPt(u, v, prog, rZ, lZ, leaf.curlBiasY, halfC);
              const eps = 0.014;
              const pu =
                u < 0.98
                  ? evalChunkPt(u + eps, v, prog, rZ, lZ, leaf.curlBiasY, halfC)
                  : evalChunkPt(u - eps, v, prog, rZ, lZ, leaf.curlBiasY, halfC);
              const pv =
                v < 0.98
                  ? evalChunkPt(u, v + eps, prog, rZ, lZ, leaf.curlBiasY, halfC)
                  : evalChunkPt(u, v - eps, prog, rZ, lZ, leaf.curlBiasY, halfC);
              const du: [number, number, number] =
                u < 0.98
                  ? [pu[0] - p0[0], pu[1] - p0[1], pu[2] - p0[2]]
                  : [p0[0] - pu[0], p0[1] - pu[1], p0[2] - pu[2]];
              const dv: [number, number, number] =
                v < 0.98
                  ? [pv[0] - p0[0], pv[1] - p0[1], pv[2] - p0[2]]
                  : [p0[0] - pv[0], p0[1] - pv[1], p0[2] - pv[2]];
              const nx = du[1] * dv[2] - du[2] * dv[1];
              const ny = du[2] * dv[0] - du[0] * dv[2];
              const nz = du[0] * dv[1] - du[1] * dv[0];
              const len = Math.hypot(nx, ny, nz) || 1;
              return [
                p0[0] + (nx / len) * halfC * offsetSign,
                p0[1] + (ny / len) * halfC * offsetSign,
                p0[2] + (nz / len) * halfC * offsetSign,
              ] as [number, number, number];
            };
            return { top: evalSurf(frontP, 1), bot: evalSurf(backP, -1) };
          };

          const pushRibbon = (
            steps: number,
            uvAt: (t: number) => [number, number],
            edgeNormal: [number, number, number],
          ) => {
            let prev = getPtEdge(...uvAt(0));
            for (let i = 1; i <= steps; i += 1) {
              const cur = getPtEdge(...uvAt(i / steps));
              const pts: readonly [[number, number, number], number][] = [
                [prev.bot, 0],
                [cur.bot, 0],
                [cur.top, 1],
                [prev.bot, 0],
                [cur.top, 1],
                [prev.top, 1],
              ];
              for (const [p, sVal] of pts) {
                edgeArr.push(p[0], p[1], p[2], edgeNormal[0], edgeNormal[1], edgeNormal[2], 0, 0, sVal);
              }
              prev = cur;
            }
          };

          const pAngle = leaf.progress * Math.PI;
          pushRibbon(14, (t) => [1, t], [Math.cos(pAngle), 0, Math.sin(pAngle)]);
          pushRibbon(12, (t) => [t, 1], [0, 1, 0]);
          pushRibbon(12, (t) => [t, 0], [0, -1, 0]);
          drawSolidGeometry(mvp, edgeArr, paperEdgeColor, 2, 0, null, 1, model);
        }
      }

      if (needsNextFrame) {
        rafRef.current = requestAnimationFrame(renderFrame);
      }
    };

    requestDrawRef.current = () => {
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(renderFrame);
    };

    if (stateRef.current.isNearViewport) {
      ensureTexturesRef.current(stateRef.current.spread);
    }
    requestDrawRef.current();

    let lastW = viewport.clientWidth;
    let resizeRaf: number | null = null;
    const ro = new ResizeObserver(() => {
      if (viewport.clientWidth === lastW) return;
      lastW = viewport.clientWidth;
      if (resizeRaf !== null) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = null;
        requestDrawRef.current();
      });
    });
    ro.observe(viewport);

    return () => {
      cancelled = true;
      ro.disconnect();
      if (resizeRaf !== null) cancelAnimationFrame(resizeRaf);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      for (const entry of texCache.values()) {
        gl.deleteTexture(entry.tex);
      }
      texCache.clear();
      if (coverFrontTex) gl.deleteTexture(coverFrontTex);
      if (coverBackTex) gl.deleteTexture(coverBackTex);
      if (coverSpineTex) gl.deleteTexture(coverSpineTex);
      if (placeholderTex) gl.deleteTexture(placeholderTex);
      if (gridVBO) gl.deleteBuffer(gridVBO);
      if (gridIBO) gl.deleteBuffer(gridIBO);
      if (solidVBO) gl.deleteBuffer(solidVBO);
      gl.deleteProgram(pageProg);
      gl.deleteProgram(solidProg);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [glActive, spreads, cover, safeSpreadAspect, launchLeaf, enqueueCascade, pageH, viewportAspect]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const relY = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;

    const st = stateRef.current;
    if (st.coverAnim) return;
    st.pendingQueue = [];
    st.pendingReturnGoal = null;
    if (st.flyingLeaves.length > 0 && !st.scrubbing) {
      const last = st.flyingLeaves[st.flyingLeaves.length - 1];
      st.spread = last.dir === 1 ? last.sheetIdx + 1 : last.sheetIdx;
      st.flyingLeaves = [];
      setCurrentSpread(st.spread);
    }

    st.pointerDown = true;
    st.scrubbing = false;
    st.lastInteractAt = performance.now();
    st.downX = e.clientX;
    st.downY = e.clientY;
    st.lastX = e.clientX;
    st.lastTime = performance.now();
    st.velX = 0;
    st.downOnRight =
      st.coverMode === 'front' ? true : st.coverMode === 'back' ? relX >= 0.42 : relX >= 0.5;
    st.curlBiasY = relY;

    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    const st = stateRef.current;

    st.isHovered = true;
    st.targetRotY = nx * MAX_TILT_Y;
    st.targetRotX = ny * MAX_TILT_X;
    requestDrawRef.current();

    if (!st.pointerDown || st.coverMode !== 'open' || st.coverAnim) return;

    const dx = e.clientX - st.downX;
    const now = performance.now();
    const dt = Math.max(1, now - st.lastTime);
    st.velX = (e.clientX - st.lastX) / dt;
    st.lastX = e.clientX;
    st.lastTime = now;

    if (!st.scrubbing && Math.abs(dx) > 6) {
      const dir: 1 | -1 = dx < 0 ? 1 : -1;
      const next = st.spread + dir;
      if (next >= 0 && next < spreads.length && !spreads[next]?.isFiller) {
        st.scrubbing = true;
        const sheetIdx = dir === 1 ? st.spread : st.spread - 1;
        const initProgress = dir === 1 ? 0 : 1;
        st.flyingLeaves = [
          {
            sheetIdx,
            dir,
            startProgress: initProgress,
            progress: initProgress,
            targetProgress: initProgress,
            startTime: now,
            durationMs: 780,
            isEaseLerp: true,
            isAutoTurn: false,
            curlBiasY: st.curlBiasY,
          },
        ];
        setIsScrubbing(true);
        ensureTexturesRef.current(next);
      }
    }

    if (st.scrubbing && st.flyingLeaves[0]) {
      const normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const leaf = st.flyingLeaves[0];
      leaf.targetProgress = 1 - normX;
      leaf.curlBiasY = Math.max(-0.5, Math.min(0.5, (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5));
      requestDrawRef.current();
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    if (!st.pointerDown) return;
    st.pointerDown = false;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    st.lastInteractAt = performance.now();
    const totalDx = e.clientX - st.downX;
    if (st.scrubbing && st.flyingLeaves[0]) {
      st.scrubbing = false;
      setIsScrubbing(false);
      const leaf = st.flyingLeaves[0];
      const nextSpread = leaf.dir === 1 ? leaf.sheetIdx + 1 : leaf.sheetIdx;

      if (leaf.dir === 1) {
        const shouldCommit = leaf.targetProgress > 0.32 || st.velX < -0.35;
        leaf.targetProgress = shouldCommit ? 1 : 0;
        if (shouldCommit) setCurrentSpread(nextSpread);
      } else {
        const shouldCommit = leaf.targetProgress < 0.68 || st.velX > 0.35;
        leaf.targetProgress = shouldCommit ? 0 : 1;
        if (shouldCommit) setCurrentSpread(nextSpread);
      }
      requestDrawRef.current();
    } else if (Math.abs(totalDx) > 28) {
      startSingleTurn(totalDx < 0 ? 1 : -1, st.curlBiasY);
    } else {
      startSingleTurn(st.downOnRight ? 1 : -1, st.curlBiasY);
    }
  };

  const handlePointerLeave = () => {
    const st = stateRef.current;
    st.isHovered = false;
    st.lastInteractAt = performance.now();
    st.targetRotX = 0;
    st.targetRotY = 0;
    requestDrawRef.current();
  };

  const handlePointerCancel = () => {
    const st = stateRef.current;
    st.pointerDown = false;
    st.isHovered = false;
    st.lastInteractAt = performance.now();
    if (st.scrubbing && st.flyingLeaves[0]) {
      st.scrubbing = false;
      setIsScrubbing(false);
      const leaf = st.flyingLeaves[0];
      leaf.targetProgress = leaf.dir === 1 ? 0 : 1;
    }
    st.targetRotX = 0;
    st.targetRotY = 0;
    requestDrawRef.current();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stateRef.current.lastInteractAt = performance.now();
      startSingleTurn(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stateRef.current.lastInteractAt = performance.now();
      startSingleTurn(-1);
    }
  };

  const activeItem = spreads[currentSpread] ?? spreads[0];
  const displayLabel =
    coverModeUi === 'front'
      ? (cover?.frontLabel ?? t('Передняя обложка', 'Front cover'))
      : coverModeUi === 'back'
        ? (cover?.backLabel ?? t('Задняя обложка', 'Back cover'))
        : activeItem.label;

  return (
    <div
      className="book3d"
      style={{ aspectRatio: `${viewportAspect.toFixed(4)} / 1` }}
      role="region"
      aria-label={resolvedAriaLabel}
    >
      <div
        ref={shadowRef}
        className="book3d__shadow"
        style={{
          transform: `translate3d(0, 12px, 0) scaleX(${startMode === 'open' ? 1 : 0.56})`,
        }}
        aria-hidden="true"
      />

      <div
        ref={viewportRef}
        className={`book3d__viewport${isScrubbing ? ' is-scrubbing' : ''}`}
        tabIndex={0}
        role="application"
        aria-label={t(
          `${resolvedAriaLabel}. ${displayLabel}. Кликните или потяните страницу, чтобы перелистнуть`,
          `${resolvedAriaLabel}. ${displayLabel}. Click or drag a page to turn`,
        )}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        onPointerCancel={handlePointerCancel}
        onKeyDown={handleKeyDown}
      >
        {glActive && <canvas ref={canvasRef} className="book3d__canvas" />}
      </div>
    </div>
  );
}
