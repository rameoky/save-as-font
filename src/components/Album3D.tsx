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
import './Album3D.css';

export interface Album3DPage {
  id: string;
  label: string;
  src: string;
  /** Rigid cloth-bound hardcover board (zero paper curl) vs soft interior paper */
  isRigidCover?: boolean;
}

interface Album3DProps {
  /** Front-side pages: index 0 = front hardcover (rigid), 1..N-1 = soft interior pages */
  pages: Album3DPage[];
  /** Texture mapped onto the physical back hardcover (-Z face of the album, revealed by 180° flip) */
  backCoverSrc: string;
  backCoverLabel?: string;
  initialPage?: number;
  /** Single sheet width / height ratio (defaults to 1240/900) */
  pageAspect?: number;
  ariaLabel?: string;
}

interface TurningSheet {
  pageIdx: number; // sheet wrapping around left spine (front = pages[pageIdx], underneath = pages[pageIdx + 1])
  dir: 1 | -1; // 1: front -> behind album (0 -> 1), -1: behind album -> front (1 -> 0)
  startProgress: number;
  progress: number; // 0 (flat on front stack) -> 1 (wrapped 360° behind back cover)
  targetProgress: number;
  startTime: number;
  durationMs: number;
  isEaseLerp: boolean;
  isAutoTurn: boolean;
  isRigid: boolean;
  curlBiasY: number;
}

interface WholeFlipAnim {
  fromYaw: number;
  toYaw: number;
  startTime: number;
  durationMs: number;
  targetBack: boolean;
  /** Optional front page to swap onto the stack mid-flip while album is edge-on at 90° */
  swapFrontPageAtMid?: number;
  swapped: boolean;
}

/* ============================================================================
   GLSL SHADERS — ZERO Z-FIGHTING, COMPACT NATURAL 360° WRAP, RIGID VS SOFT PAPER
   ============================================================================ */

const SHEET_VERT = `
precision mediump float;

attribute vec2 aUV;

uniform mat4 uMVP;
uniform float uMode;        // 0 = resting sheet on stack, 1 = turning/wrapping sheet
uniform float uProgress;    // 0 (flat on front) -> 1 (wrapped behind back cover)
uniform float uStackZ;      // resting top of front paper stack
uniform float uBackZ;       // Z behind back hardcover where turned sheet tucks cleanly
uniform float uPageW;
uniform float uPageH;
uniform float uIsRigid;     // 1.0 = rigid hardcover board (no curl), 0.0 = soft paper
uniform float uCurlBiasY;   // -0.5..+0.5 vertical grab bias

varying vec2 vUV;
varying vec3 vNormal;
varying float vHingeDist;

const float PI = 3.14159265359;

vec3 evalSheetPos(vec2 uv) {
  float u = uv.x; // 0 = left spine hinge, 1 = right outer edge
  float v = uv.y;
  float y = (v - 0.5) * uPageH;
  float spineX = -uPageW * 0.5;

  // Very subtle paper curve on soft sheets; rigid hardcover stays flat and strictly above soft stack
  float spineRise = smoothstep(0.0, 0.14, u);
  float gentleArch = (1.0 - uIsRigid) * 0.005 * sin(u * PI) * spineRise;
  float coverLift = uIsRigid * 0.009;

  if (uMode < 0.5) {
    float x = spineX + u * uPageW;
    float z = uStackZ + gentleArch + coverLift;
    return vec3(x, y, z);
  } else {
    float p = clamp(uProgress, 0.0, 1.0);
    float baseTheta = p * 2.0 * PI;

    // Gentle rag-paper flex during front lift & wrap behind; zero flex on rigid hardcover
    float liftWave = sin(min(baseTheta, PI));
    float backWave = sin(max(0.0, baseTheta - PI));
    float cornerTilt = (v - 0.5 - uCurlBiasY * 0.65) * 0.14 * u;
    float softLag = (1.0 - uIsRigid) * (
      liftWave * (0.30 * pow(max(u, 0.0001), 1.28) - cornerTilt) +
      backWave * (0.16 * pow(max(u, 0.0001), 1.2))
    );
    float theta = clamp(baseTheta - softLag, 0.0, 2.0 * PI);

    // Hinge hugs the exact U-profile of the spine (top -> outer left wall -> behind back cover)
    // so the sheet stays physically attached to the spine with ZERO air gap and ZERO intersection!
    float spineOuterX = -(uPageW * 0.5 + 0.0153);
    float tTop = smoothstep(0.24, 0.48, p);
    float tDown = smoothstep(0.46, 0.68, p);
    float tBack = smoothstep(0.66, 0.90, p);
    float hingeX = mix(mix(spineX, spineOuterX, tTop), spineX, tBack);

    float frontClearZ = uStackZ + 0.004 + coverLift;
    float hingeZ = mix(frontClearZ, uBackZ, tDown);

    // Compact natural tuck as sheet sweeps past the left spine so it curves neatly behind without flying off-screen
    float leftPeak = sin(p * PI);
    float tuck = mix(1.0 - 0.28 * leftPeak * leftPeak, 1.0 - 0.16 * leftPeak * leftPeak, uIsRigid);
    float r = u * uPageW * tuck;

    float x = hingeX + cos(theta) * r;

    // Gentle Z depth so the sheet stays well-proportioned and never looms huge into the camera
    float zScale = theta <= PI ? 0.50 : 0.42;
    float extraArch = (1.0 - uIsRigid) * liftWave * 0.024 * sin(u * PI);
    float z = hingeZ + gentleArch * (1.0 - 0.85 * (liftWave + backWave)) + sin(theta) * r * zScale + extraArch;
    return vec3(x, y, z);
  }
}

void main() {
  vUV = aUV;
  vHingeDist = aUV.x;

  vec3 pos = evalSheetPos(aUV);

  // Central finite differences keep normals valid right up to u=1 / v=1
  float eps = 0.012;
  vec3 posU0 = evalSheetPos(vec2(max(0.0, aUV.x - eps), aUV.y));
  vec3 posU1 = evalSheetPos(vec2(min(1.0, aUV.x + eps), aUV.y));
  vec3 posV0 = evalSheetPos(vec2(aUV.x, max(0.0, aUV.y - eps)));
  vec3 posV1 = evalSheetPos(vec2(aUV.x, min(1.0, aUV.y + eps)));
  vec3 norm = normalize(cross(posU1 - posU0, posV1 - posV0));
  if (length(norm) < 0.001) {
    norm = vec3(0.0, 0.0, 1.0);
  }
  vNormal = norm;

  gl_Position = uMVP * vec4(pos, 1.0);
}
`;

const SHEET_FRAG = `
precision mediump float;

uniform sampler2D uTex;
uniform float uMode;
uniform float uProgress;
uniform float uTurnShadow;
uniform float uIsRigid;
uniform float uSeed;

varying vec2 vUV;
varying vec3 vNormal;
varying float vHingeDist;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.1);
  return fract(p.x * p.y);
}

void main() {
  vec2 texUV = vec2(vUV.x, 1.0 - vUV.y);
  vec3 col;

  if (uMode < 0.5 || gl_FrontFacing) {
    col = texture2D(uTex, texUV).rgb;
  } else if (uIsRigid > 0.5) {
    // Inside lining of dark charcoal front hardcover (aged linen endpaper)
    float grain = (hash21(floor(vUV * 220.0)) - 0.5) * 0.022;
    float vig = 1.0 - 0.05 * length(vUV - vec2(0.5));
    col = vec3(0.76, 0.72, 0.63) * vig + vec3(grain);
  } else {
    // Antique warm cream reverse of soft interior plate paper
    float grain = (hash21(floor(vUV * 240.0)) - 0.5) * 0.02;
    float fiber = sin(vUV.y * 180.0 + sin(vUV.x * 16.0) * 1.4) * 0.006;
    float vig = 1.0 - 0.04 * length(vUV - vec2(0.5));
    col = vec3(0.905, 0.878, 0.815) * vig + vec3(grain + fiber);
  }

  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) {
    n = -n;
  }

  vec3 lightDir = normalize(vec3(-0.24, 0.36, 0.94));
  float ndl = max(dot(n, lightDir), 0.0);
  float lighting = 0.75 + 0.27 * ndl;

  float spineAO = 1.0 - 0.10 * exp(-vHingeDist * 16.0);

  float castShadow = 1.0;
  if (uMode < 0.5 && uTurnShadow > 0.001) {
    float frontP = clamp(uProgress * 2.0, 0.0, 1.0);
    float waveFront = clamp(1.0 - frontP * 1.15, 0.0, 1.0);
    float band = smoothstep(waveFront - 0.45, waveFront, vHingeDist) *
                 (1.0 - smoothstep(waveFront, waveFront + 0.28, vHingeDist));
    castShadow = 1.0 - uTurnShadow * 0.20 * (0.30 + 0.70 * band);
  }

  float paperMicro = 1.0 + (hash21(floor(vUV * 220.0 + uSeed)) - 0.5) * 0.009;

  float edgeAA = 1.0;
  if (uIsRigid < 0.5) {
    float waveR = (sin(vUV.y * 19.0 + uSeed * 4.1) * 0.55 + sin(vUV.y * 44.0 + uSeed * 8.3) * 0.45) * 0.5 + 0.5;
    float waveT = (sin(vUV.x * 17.0 + uSeed * 2.9) * 0.58 + sin(vUV.x * 39.0 + uSeed * 6.7) * 0.42) * 0.5 + 0.5;
    float waveB = (sin(vUV.x * 18.0 + uSeed * 5.8) * 0.56 + sin(vUV.x * 41.0 + uSeed * 3.1) * 0.44) * 0.5 + 0.5;
    float aaR = 1.0 - smoothstep(1.0 - 0.0016 * waveR - 0.0010, 1.0 - 0.0016 * waveR, vUV.x);
    float aaT = 1.0 - smoothstep(1.0 - 0.0014 * waveT - 0.0009, 1.0 - 0.0014 * waveT, vUV.y);
    float aaB = smoothstep(0.0014 * waveB, 0.0014 * waveB + 0.0009, vUV.y);
    edgeAA = aaR * aaT * aaB;
    if (edgeAA < 0.003) {
      discard;
    }
  }

  vec3 finalCol = col * paperMicro * lighting * spineAO * castShadow;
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

varying vec3 vNorm;
varying vec2 vUV;
varying float vStripe;
varying vec3 vPos;

void main() {
  vNorm = aNorm;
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
  vec3 lightDir = normalize(vec3(-0.24, 0.36, 0.94));
  vec3 n = normalize(vNorm);
  if (!gl_FrontFacing) {
    n = -n;
  }
  float ndl = max(dot(n, lightDir), 0.0);
  float shade = uUseTex > 0.5 ? (0.76 + 0.26 * ndl) : (0.64 + 0.36 * ndl);

  vec3 baseCol = uUseTex > 0.5 ? texture2D(uTex, vUV).rgb : uColor;
  vec3 col = baseCol * shade;

  if (uUseTex < 0.5) {
    if (uIsPaperEdge > 1.5) {
      // Woven dark charcoal buckram/linen spine cloth with subtle vertical binding ribs
      float warp = sin(vPos.x * 520.0);
      float weft = sin(vPos.y * 520.0);
      float weave = (warp * 0.5 + weft * 0.5) * 0.032;
      float rib = sin(vPos.x * 190.0) * 0.022;
      float grain = (hash21(floor(vPos.xy * 180.0)) - 0.5) * 0.045;
      col *= (0.97 + weave + rib + grain);
    } else if (uIsPaperEdge > 0.5) {
      float layer = sin(vStripe * 320.0 + sin(vPos.y * 18.0) * 1.1);
      float grain = hash21(floor(vPos.xy * 120.0)) - 0.5;
      col *= (0.94 + 0.055 * layer + 0.024 * grain);
    } else {
      // Subtle charcoal cloth grain on cover board edges
      float weave = (sin(vPos.x * 460.0) + sin(vPos.y * 460.0)) * 0.014;
      float grain = hash21(floor(vPos.xy * 160.0)) - 0.5;
      col *= (0.96 + weave + 0.055 * grain);
    }
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

/* ============================================================================
   MATRIX & GEOMETRY HELPERS (LEAN OFF-CENTER FRUSTUM FOR 60FPS + ZERO CLIPPING)
   ============================================================================ */

const BLEED_L = 0.82;
const BLEED_R = 0.14;
const BLEED_T = 0.26;
const BLEED_B = 0.26;

function mat4OffCenterPerspective(
  baseFovRad: number,
  canvasAspect: number,
  near: number,
  far: number,
): Float32Array {
  const scaleX = 1 + BLEED_L + BLEED_R;
  const scaleY = 1 + BLEED_T + BLEED_B;
  const tanHalf = Math.tan(baseFovRad * 0.5) * scaleY;
  const f = 1 / tanHalf;
  const nf = 1 / (near - far);

  const cx = (BLEED_L + 0.5) / scaleX;
  const cy = (BLEED_T + 0.5) / scaleY;
  const ndcShiftX = 2 * cx - 1;
  const ndcShiftY = 1 - 2 * cy;

  const out = new Float32Array(16);
  out[0] = f / canvasAspect;
  out[5] = f;
  out[8] = -ndcShiftX;
  out[9] = -ndcShiftY;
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
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.error('[Album3D] Shader error:', gl.getShaderInfoLog(sh));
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
    console.error('[Album3D] Link error:', gl.getProgramInfoLog(prog));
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
      verts[vi++] = c / cols;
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
      indices[ii++] = i3;
      indices[ii++] = i0;
      indices[ii++] = i3;
      indices[ii++] = i2;
    }
  }
  return { verts, indices };
}

function pushSolidQuad(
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

function appendSolidBox(
  out: number[],
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  skipMinusZ = false,
) {
  pushSolidQuad(out, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
  if (!skipMinusZ) {
    pushSolidQuad(out, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
  }
  pushSolidQuad(out, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]);
  pushSolidQuad(out, [x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [-1, 0, 0]);
  pushSolidQuad(out, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
  pushSolidQuad(out, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) * 0.5;
}

const PAGE_H = 1.0;
const MAX_TILT_Y = 0.042;
const MAX_TILT_X = 0.032;
const MAX_CACHED_TEXTURES = 24;

export function Album3D({
  pages,
  backCoverSrc,
  backCoverLabel,
  initialPage = 4,
  pageAspect = 1240 / 900,
  ariaLabel,
}: Album3DProps) {
  const { t } = useLanguage();
  const resolvedBackCoverLabel = backCoverLabel ?? t('Задняя обложка', 'Back cover');
  const resolvedAriaLabel =
    ariaLabel ??
    t(
      'Интерактивный 3D-альбом с перелистыванием по одному листу',
      'Interactive 3D album with single-sheet turning',
    );
  const safeInitial = Math.max(0, Math.min(pages.length - 1, initialPage));
  const safeAspect = Math.max(0.75, Math.min(2.2, pageAspect));
  const pageW = PAGE_H * safeAspect;
  const viewportAspect = safeAspect * 1.035;

  const totalStops = pages.length + 1;
  const [currentStop, setCurrentStop] = useState(safeInitial);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glActive = useWebGLActive(viewportRef);

  const stateRef = useRef({
    page: safeInitial,
    isBackView: false,
    flipYaw: 0, // 0 = front side, -PI = flipped naturally forward onto Back Hardcover
    wholeFlip: null as WholeFlipAnim | null,
    turning: null as TurningSheet | null,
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
  const ensureTexturesRef = useRef<(centerIdx: number) => void>(() => {});

  const startWholeFlip = useCallback(
    (toBack: boolean, dir: 1 | -1, swapFrontPage?: number) => {
      const st = stateRef.current;
      st.turning = null;
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // Natural physical flip direction:
      // forward (+1) from front (0) -> back (-PI): right edge swings forward toward viewer!
      // forward (+1) from back (-PI) -> front (-2*PI -> normalized 0): continues smoothly in same direction!
      // backward (-1) from back (-PI) -> front (0): reverses smoothly back!
      // backward (-1) from front (0) -> back (+PI -> normalized -PI): flips backward naturally!
      const startYaw = st.isBackView ? -Math.PI : 0;
      const targetYaw = toBack
        ? dir === 1
          ? -Math.PI
          : Math.PI
        : dir === 1
          ? -Math.PI * 2
          : 0;

      const targetStop = toBack ? pages.length : (swapFrontPage ?? st.page);

      if (reduced) {
        if (swapFrontPage !== undefined) st.page = swapFrontPage;
        st.isBackView = toBack;
        st.flipYaw = toBack ? -Math.PI : 0;
        st.wholeFlip = null;
        setCurrentStop(targetStop);
        ensureTexturesRef.current(st.page);
        requestDrawRef.current();
        return;
      }

      if (swapFrontPage !== undefined) {
        ensureTexturesRef.current(swapFrontPage);
      }

      st.flipYaw = startYaw;
      st.wholeFlip = {
        fromYaw: startYaw,
        toYaw: targetYaw,
        startTime: performance.now(),
        durationMs: 1120,
        targetBack: toBack,
        swapFrontPageAtMid: swapFrontPage,
        swapped: false,
      };
      setCurrentStop(targetStop);
      requestDrawRef.current();
    },
    [pages.length],
  );

  const stepAlbum = useCallback(
    (direction: 1 | -1, biasY = 0, auto = false) => {
      const st = stateRef.current;
      if (st.wholeFlip) return;

      if (st.turning && !st.scrubbing) {
        const prev = st.turning;
        st.page = prev.dir === 1 ? prev.pageIdx + 1 : prev.pageIdx;
        st.turning = null;
      }

      if (st.isBackView) {
        if (direction === -1) {
          startWholeFlip(false, -1, pages.length - 1);
        } else {
          startWholeFlip(false, 1, 0);
        }
        return;
      }

      if (direction === 1 && st.page >= pages.length - 1) {
        startWholeFlip(true, 1);
        return;
      }

      if (direction === -1 && st.page <= 0) {
        startWholeFlip(true, -1);
        return;
      }

      const target = st.page + direction;
      if (target < 0 || target >= pages.length) return;

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        st.page = target;
        setCurrentStop(target);
        ensureTexturesRef.current(target);
        requestDrawRef.current();
        return;
      }

      const actualDir: 1 | -1 = target > st.page ? 1 : -1;
      const sheetIdx = actualDir === 1 ? st.page : st.page - 1;
      const initP = actualDir === 1 ? 0 : 1;
      const isRigid = Boolean(pages[sheetIdx]?.isRigidCover);

      st.turning = {
        pageIdx: sheetIdx,
        dir: actualDir,
        startProgress: initP,
        progress: initP,
        targetProgress: actualDir === 1 ? 1 : 0,
        startTime: performance.now(),
        // Smooth, unhurried 360° wrap pacing (no harsh snap!)
        durationMs: auto ? 1580 : isRigid ? 1380 : 1320,
        isEaseLerp: false,
        isAutoTurn: auto,
        isRigid,
        curlBiasY: biasY,
      };

      setCurrentStop(target);
      ensureTexturesRef.current(target);
      requestDrawRef.current();
    },
    [pages, startWholeFlip],
  );

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      stateRef.current.isNearViewport = true;
      stateRef.current.isVisibleInViewport = true;
      ensureTexturesRef.current(stateRef.current.page);
      return;
    }

    const preloadIo = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            stateRef.current.isNearViewport = true;
            ensureTexturesRef.current(stateRef.current.page);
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
      if (!st.isVisibleInViewport) return;
      if (st.isHovered || st.pointerDown || st.scrubbing || st.turning || st.wholeFlip) return;
      if (performance.now() - st.lastInteractAt < 8500) return;

      stepAlbum(1, -0.14, true);
    }, 9000);

    return () => window.clearInterval(timer);
  }, [stepAlbum]);

  // Main WebGL setup & zero-allocation 60fps render loop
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

    const sheetProg = createProgram(gl, SHEET_VERT, SHEET_FRAG);
    const solidProg = createProgram(gl, SOLID_VERT, SOLID_FRAG);
    if (!sheetProg || !solidProg) return;

    const grid = buildGridUV(28, 16);
    const gridVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, gridVBO);
    gl.bufferData(gl.ARRAY_BUFFER, grid.verts, gl.STATIC_DRAW);

    const gridIBO = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIBO);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, grid.indices, gl.STATIC_DRAW);

    // Pre-build static cover & backFace VBOs ONCE (zero per-frame JS array allocations!)
    const coverBottom = -0.014;
    const coverTop = -0.001;
    const overhang = 0.011;
    const halfW = pageW * 0.5;
    const halfH = PAGE_H * 0.5;

    const makeStaticBuf = (arr: number[]) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      return { buf: b, count: arr.length / 9 };
    };

    const coverArr: number[] = [];
    appendSolidBox(
      coverArr,
      -(halfW + overhang),
      halfW + overhang,
      -(halfH + overhang),
      halfH + overhang,
      coverBottom,
      coverTop,
      true,
    );
    const coverStatic = makeStaticBuf(coverArr);

    const backFaceArr: number[] = [];
    pushSolidQuad(
      backFaceArr,
      [halfW + overhang, -(halfH + overhang), coverBottom],
      [-(halfW + overhang), -(halfH + overhang), coverBottom],
      [-(halfW + overhang), halfH + overhang, coverBottom],
      [halfW + overhang, halfH + overhang, coverBottom],
      [0, 0, -1],
      [
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0],
      ],
    );
    const backFaceStatic = makeStaticBuf(backFaceArr);

    const spineDynVBO = gl.createBuffer();
    const stackDynVBO = gl.createBuffer();
    let lastStackTopZ = -1;
    let spineCount = 0;
    let stackCount = 0;

    const updateDynamicStacks = (stackTopZ: number) => {
      if (Math.abs(stackTopZ - lastStackTopZ) < 0.0004) return;
      lastStackTopZ = stackTopZ;

      const spArr: number[] = [];
      // Outer spine cap matches hardcover height exactly (never protrudes above/below)
      appendSolidBox(
        spArr,
        -(halfW + overhang + 0.004),
        -(halfW + 0.001),
        -(halfH + overhang),
        halfH + overhang,
        coverBottom,
        coverTop,
      );
      // Inner cloth binding spine stays strictly within paper height & below top sheet Z
      if (stackTopZ - 0.001 > coverTop) {
        appendSolidBox(
          spArr,
          -(halfW + overhang + 0.004),
          -(halfW + 0.001),
          -(halfH - 0.001),
          halfH - 0.001,
          coverTop,
          stackTopZ - 0.001,
        );
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, spineDynVBO);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spArr), gl.DYNAMIC_DRAW);
      spineCount = spArr.length / 9;

      const stArr: number[] = [];
      appendSolidBox(
        stArr,
        -(halfW - 0.001),
        halfW - 0.003,
        -(halfH - 0.003),
        halfH - 0.003,
        coverTop,
        Math.max(coverTop + 0.002, stackTopZ - 0.001),
      );
      gl.bindBuffer(gl.ARRAY_BUFFER, stackDynVBO);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(stArr), gl.DYNAMIC_DRAW);
      stackCount = stArr.length / 9;
    };

    const makeColorTex = (rgba: [number, number, number, number]) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
      return t;
    };

    const placeholderTex = makeColorTex([232, 228, 218, 255]);
    let backCoverTex: WebGLTexture | null = makeColorTex([62, 64, 57, 255]);

    let cancelled = false;
    const uploadTex = (img: HTMLImageElement): WebGLTexture | null => {
      if (cancelled || gl.isContextLost()) return null;
      const tex = gl.createTexture();
      if (!tex) return null;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      return tex;
    };

    const backImg = new Image();
    backImg.decoding = 'async';
    backImg.crossOrigin = 'anonymous';
    backImg.onload = () => {
      const finish = () => {
        const tex = uploadTex(backImg);
        if (tex) {
          if (backCoverTex) gl.deleteTexture(backCoverTex);
          backCoverTex = tex;
          requestDrawRef.current();
        }
      };
      if (typeof backImg.decode === 'function') {
        backImg.decode().then(finish, finish);
      } else {
        finish();
      }
    };
    backImg.src = backCoverSrc;

    const texCache = new Map<number, { tex: WebGLTexture; lastUsed: number }>();
    const loadingSet = new Set<number>();
    let useClock = 0;

    const loadPageTexture = (idx: number) => {
      if (idx < 0 || idx >= pages.length) return;
      if (texCache.has(idx) || loadingSet.has(idx)) return;
      loadingSet.add(idx);

      const img = new Image();
      img.decoding = 'async';
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const finish = () => {
          loadingSet.delete(idx);
          const tex = uploadTex(img);
          if (!tex) return;
          useClock += 1;
          texCache.set(idx, { tex, lastUsed: useClock });

          if (texCache.size > MAX_CACHED_TEXTURES) {
            let evictKey: number | null = null;
            let oldest = Infinity;
            for (const [k, entry] of texCache.entries()) {
              if (Math.abs(k - stateRef.current.page) <= 3 || k === 0 || k === pages.length - 1) continue;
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
        if (typeof img.decode === 'function') {
          img.decode().then(finish, finish);
        } else {
          finish();
        }
      };
      img.onerror = () => {
        loadingSet.delete(idx);
      };
      img.src = pages[idx].src;
    };

    const getTexture = (idx: number): WebGLTexture => {
      const entry = texCache.get(idx);
      if (entry) {
        useClock += 1;
        entry.lastUsed = useClock;
        return entry.tex;
      }
      loadPageTexture(idx);
      return placeholderTex!;
    };

    ensureTexturesRef.current = (centerIdx: number) => {
      if (!stateRef.current.isNearViewport) return;
      for (let d = -2; d <= 3; d += 1) {
        loadPageTexture(centerIdx + d);
      }
      loadPageTexture(0);
      loadPageTexture(pages.length - 1);
    };

    const pLoc = {
      aUV: gl.getAttribLocation(sheetProg, 'aUV'),
      uMVP: gl.getUniformLocation(sheetProg, 'uMVP'),
      uMode: gl.getUniformLocation(sheetProg, 'uMode'),
      uProgress: gl.getUniformLocation(sheetProg, 'uProgress'),
      uStackZ: gl.getUniformLocation(sheetProg, 'uStackZ'),
      uBackZ: gl.getUniformLocation(sheetProg, 'uBackZ'),
      uPageW: gl.getUniformLocation(sheetProg, 'uPageW'),
      uPageH: gl.getUniformLocation(sheetProg, 'uPageH'),
      uIsRigid: gl.getUniformLocation(sheetProg, 'uIsRigid'),
      uCurlBiasY: gl.getUniformLocation(sheetProg, 'uCurlBiasY'),
      uTex: gl.getUniformLocation(sheetProg, 'uTex'),
      uTurnShadow: gl.getUniformLocation(sheetProg, 'uTurnShadow'),
      uSeed: gl.getUniformLocation(sheetProg, 'uSeed'),
    };

    const sLoc = {
      aPos: gl.getAttribLocation(solidProg, 'aPos'),
      aNorm: gl.getAttribLocation(solidProg, 'aNorm'),
      aUV: gl.getAttribLocation(solidProg, 'aUV'),
      aStripe: gl.getAttribLocation(solidProg, 'aStripe'),
      uMVP: gl.getUniformLocation(solidProg, 'uMVP'),
      uTex: gl.getUniformLocation(solidProg, 'uTex'),
      uUseTex: gl.getUniformLocation(solidProg, 'uUseTex'),
      uColor: gl.getUniformLocation(solidProg, 'uColor'),
      uIsPaperEdge: gl.getUniformLocation(solidProg, 'uIsPaperEdge'),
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

    const drawSolidBuf = (
      buf: WebGLBuffer | null,
      count: number,
      mvp: Float32Array,
      color: [number, number, number],
      isPaperEdge: number,
      tex: WebGLTexture | null = null,
    ) => {
      if (!buf || count === 0) return;
      gl.useProgram(solidProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);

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
      gl.uniform3f(sLoc.uColor, color[0], color[1], color[2]);
      gl.uniform1f(sLoc.uIsPaperEdge, isPaperEdge);
      if (tex) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(sLoc.uTex, 0);
        gl.uniform1f(sLoc.uUseTex, 1);
      } else {
        gl.uniform1f(sLoc.uUseTex, 0);
      }
      gl.drawArrays(gl.TRIANGLES, 0, count);
    };

    const renderFrame = (now: number) => {
      rafRef.current = null;
      const st = stateRef.current;
      let needsNext = false;

      // 1) Advance 180° whole-album flip onto/off Back Hardcover
      if (st.wholeFlip) {
        const wf = st.wholeFlip;
        const rawT = Math.min(1, Math.max(0, (now - wf.startTime) / Math.max(1, wf.durationMs)));
        st.flipYaw = wf.fromYaw + (wf.toYaw - wf.fromYaw) * easeInOutSine(rawT);

        if (!wf.swapped && rawT >= 0.5 && wf.swapFrontPageAtMid !== undefined) {
          st.page = wf.swapFrontPageAtMid;
          wf.swapped = true;
          ensureTexturesRef.current(st.page);
        }

        if (rawT >= 1) {
          st.isBackView = wf.targetBack;
          // Normalize angle cleanly to 0 or -PI
          st.flipYaw = wf.targetBack ? -Math.PI : 0;
          st.wholeFlip = null;
        } else {
          needsNext = true;
        }
      }

      // 2) Advance single-sheet 360° wrap-behind turn
      if (st.turning) {
        const sheet = st.turning;
        if (st.scrubbing) {
          sheet.progress += (sheet.targetProgress - sheet.progress) * 0.3;
          if (Math.abs(sheet.targetProgress - sheet.progress) > 0.0005) {
            needsNext = true;
          }
        } else if (sheet.isEaseLerp) {
          sheet.progress += (sheet.targetProgress - sheet.progress) * 0.1;
          if (Math.abs(sheet.targetProgress - sheet.progress) < 0.0008) {
            const committed =
              (sheet.dir === 1 && sheet.targetProgress > 0.5) ||
              (sheet.dir === -1 && sheet.targetProgress < 0.5);
            if (committed) {
              st.page = sheet.dir === 1 ? sheet.pageIdx + 1 : sheet.pageIdx;
            }
            st.turning = null;
            setCurrentStop(st.page);
            ensureTexturesRef.current(st.page);
          } else {
            needsNext = true;
          }
        } else {
          const rawT = Math.min(1, Math.max(0, (now - sheet.startTime) / Math.max(1, sheet.durationMs)));
          const eased = easeInOutSine(rawT);
          sheet.progress = sheet.startProgress + (sheet.targetProgress - sheet.startProgress) * eased;
          if (rawT >= 1) {
            st.page = sheet.dir === 1 ? sheet.pageIdx + 1 : sheet.pageIdx;
            st.turning = null;
            setCurrentStop(st.page);
            ensureTexturesRef.current(st.page);
          } else {
            needsNext = true;
          }
        }
      }

      // 3) Smooth gentle hover 3D tilt
      const tiltLerp = 0.13;
      st.rotX += (st.targetRotX - st.rotX) * tiltLerp;
      st.rotY += (st.targetRotY - st.rotY) * tiltLerp;
      if (
        Math.abs(st.targetRotX - st.rotX) > 0.0005 ||
        Math.abs(st.targetRotY - st.rotY) > 0.0005
      ) {
        needsNext = true;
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

      const canvasAspect = canvas.width / Math.max(1, canvas.height);
      const proj = mat4OffCenterPerspective((22.5 * Math.PI) / 180, canvasAspect, 0.1, 20.0);
      const view = mat4Translate(0, 0, -2.75);
      const tiltM = mat4Multiply(mat4RotateX(st.rotX), mat4RotateY(st.rotY));
      const model = mat4Multiply(tiltM, mat4RotateY(st.flipYaw));
      const mvp = mat4Multiply(proj, mat4Multiply(view, model));

      const effectivePage = st.turning ? st.turning.pageIdx + st.turning.progress : st.page;
      const remainingFrac = pages.length > 1 ? 1 - effectivePage / (pages.length - 1) : 0.5;
      const stackTopZ = 0.010 + 0.030 * remainingFrac;
      updateDynamicStacks(stackTopZ);

      // 1) Draw rigid back hardcover, textured back face, woven charcoal cloth spine, and layered paper stack
      drawSolidBuf(coverStatic.buf, coverStatic.count, mvp, [0.22, 0.23, 0.20], 0);
      drawSolidBuf(backFaceStatic.buf, backFaceStatic.count, mvp, [0.22, 0.23, 0.20], 0, backCoverTex);
      drawSolidBuf(spineDynVBO, spineCount, mvp, [0.22, 0.23, 0.20], 2);
      drawSolidBuf(stackDynVBO, stackCount, mvp, [0.90, 0.87, 0.80], 1);

      // 2) Draw resting sheet on top of front stack
      const basePageIdx = st.turning ? Math.min(pages.length - 1, st.turning.pageIdx + 1) : st.page;
      const baseIsRigid = pages[basePageIdx]?.isRigidCover ? 1.0 : 0.0;
      const turnProg = st.turning ? st.turning.progress : 0;
      const turnShadow = st.turning ? Math.sin(Math.min(1, turnProg * 2) * Math.PI) : 0;

      gl.useProgram(sheetProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, gridVBO);
      gl.enableVertexAttribArray(pLoc.aUV);
      gl.vertexAttribPointer(pLoc.aUV, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridIBO);

      gl.uniformMatrix4fv(pLoc.uMVP, false, mvp);
      gl.uniform1f(pLoc.uPageW, pageW);
      gl.uniform1f(pLoc.uPageH, PAGE_H);
      gl.uniform1f(pLoc.uStackZ, stackTopZ);
      gl.uniform1f(pLoc.uBackZ, coverBottom - 0.008);
      gl.uniform1i(pLoc.uTex, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, getTexture(basePageIdx));
      gl.uniform1f(pLoc.uMode, 0);
      gl.uniform1f(pLoc.uProgress, turnProg);
      gl.uniform1f(pLoc.uTurnShadow, turnShadow);
      gl.uniform1f(pLoc.uIsRigid, baseIsRigid);
      gl.uniform1f(pLoc.uCurlBiasY, 0);
      gl.uniform1f(pLoc.uSeed, basePageIdx * 1.7 + 0.5);
      gl.drawElements(gl.TRIANGLES, grid.indices.length, gl.UNSIGNED_SHORT, 0);

      // 3) Draw turning sheet wrapping smoothly around left spine to back
      if (st.turning) {
        const sheet = st.turning;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, getTexture(sheet.pageIdx));
        gl.uniform1f(pLoc.uMode, 1);
        gl.uniform1f(pLoc.uProgress, sheet.progress);
        gl.uniform1f(pLoc.uTurnShadow, 0);
        gl.uniform1f(pLoc.uIsRigid, sheet.isRigid ? 1.0 : 0.0);
        gl.uniform1f(pLoc.uCurlBiasY, sheet.curlBiasY);
        gl.uniform1f(pLoc.uSeed, sheet.pageIdx * 1.7 + 0.5);
        gl.drawElements(gl.TRIANGLES, grid.indices.length, gl.UNSIGNED_SHORT, 0);
      }

      if (needsNext) {
        rafRef.current = requestAnimationFrame(renderFrame);
      }
    };

    requestDrawRef.current = () => {
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(renderFrame);
    };

    if (stateRef.current.isNearViewport) {
      ensureTexturesRef.current(stateRef.current.page);
    }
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
      for (const entry of texCache.values()) {
        gl.deleteTexture(entry.tex);
      }
      texCache.clear();
      if (placeholderTex) gl.deleteTexture(placeholderTex);
      if (backCoverTex) gl.deleteTexture(backCoverTex);
      if (gridVBO) gl.deleteBuffer(gridVBO);
      if (gridIBO) gl.deleteBuffer(gridIBO);
      if (coverStatic.buf) gl.deleteBuffer(coverStatic.buf);
      if (backFaceStatic.buf) gl.deleteBuffer(backFaceStatic.buf);
      if (spineDynVBO) gl.deleteBuffer(spineDynVBO);
      if (stackDynVBO) gl.deleteBuffer(stackDynVBO);
      gl.deleteProgram(sheetProg);
      gl.deleteProgram(solidProg);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [glActive, pages, backCoverSrc, pageW]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const relY = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;

    const st = stateRef.current;
    if (st.wholeFlip) return;

    if (st.turning && !st.scrubbing) {
      st.page = st.turning.dir === 1 ? st.turning.pageIdx + 1 : st.turning.pageIdx;
      st.turning = null;
      setCurrentStop(st.page);
    }

    st.pointerDown = true;
    st.scrubbing = false;
    st.lastInteractAt = performance.now();
    st.downX = e.clientX;
    st.downY = e.clientY;
    st.lastX = e.clientX;
    st.lastTime = performance.now();
    st.velX = 0;
    st.downOnRight = relX >= 0.32;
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

    if (!st.pointerDown || st.wholeFlip) return;

    const dx = e.clientX - st.downX;
    const now = performance.now();
    const dt = Math.max(1, now - st.lastTime);
    st.velX = (e.clientX - st.lastX) / dt;
    st.lastX = e.clientX;
    st.lastTime = now;

    if (st.isBackView) return;

    if (!st.scrubbing && Math.abs(dx) > 6) {
      const dir: 1 | -1 = dx < 0 ? 1 : -1;
      const next = st.page + dir;
      if (next >= 0 && next < pages.length) {
        st.scrubbing = true;
        const sheetIdx = dir === 1 ? st.page : st.page - 1;
        const initP = dir === 1 ? 0 : 1;
        st.turning = {
          pageIdx: sheetIdx,
          dir,
          startProgress: initP,
          progress: initP,
          targetProgress: initP,
          startTime: now,
          durationMs: 1320,
          isEaseLerp: true,
          isAutoTurn: false,
          isRigid: Boolean(pages[sheetIdx]?.isRigidCover),
          curlBiasY: st.curlBiasY,
        };
        setIsScrubbing(true);
        ensureTexturesRef.current(next);
      }
    }

    if (st.scrubbing && st.turning) {
      const dragSpan = Math.max(180, rect.width * 0.72);
      if (st.turning.dir === 1) {
        st.turning.targetProgress = Math.max(0, Math.min(0.56, -dx / dragSpan));
      } else {
        st.turning.targetProgress = Math.max(0.44, Math.min(1, 1 - dx / dragSpan));
      }
      st.turning.curlBiasY = Math.max(
        -0.5,
        Math.min(0.5, (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5),
      );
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

    const totalDx = e.clientX - st.downX;
    const totalDy = e.clientY - st.downY;

    if (st.scrubbing && st.turning) {
      st.scrubbing = false;
      setIsScrubbing(false);
      const sheet = st.turning;
      const flickLeft = st.velX < -0.32;
      const flickRight = st.velX > 0.32;
      const commit =
        sheet.dir === 1
          ? flickLeft || sheet.progress > 0.20
          : !(flickRight || sheet.progress < 0.44);
      sheet.startProgress = sheet.progress;
      sheet.targetProgress = commit ? 1 : 0;
      sheet.dir = commit ? 1 : -1;
      sheet.startTime = performance.now();
      const remaining = Math.abs(sheet.targetProgress - sheet.progress);
      sheet.durationMs = Math.max(880, Math.round((sheet.isRigid ? 1420 : 1340) * remaining));
      sheet.isEaseLerp = false;
      requestDrawRef.current();
    } else if (Math.abs(totalDx) > 36 && Math.abs(totalDx) > Math.abs(totalDy)) {
      stepAlbum(totalDx < 0 ? 1 : -1, st.curlBiasY, false);
    } else if (Math.abs(totalDx) < 8 && Math.abs(totalDy) < 8) {
      stepAlbum(st.downOnRight ? 1 : -1, st.curlBiasY, false);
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
    if (st.scrubbing && st.turning) {
      st.scrubbing = false;
      setIsScrubbing(false);
      st.turning.targetProgress = st.turning.dir === 1 ? 0 : 1;
    }
    st.targetRotX = 0;
    st.targetRotY = 0;
    requestDrawRef.current();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stateRef.current.lastInteractAt = performance.now();
      stepAlbum(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stateRef.current.lastInteractAt = performance.now();
      stepAlbum(-1);
    }
  };

  const activeLabel =
    currentStop >= pages.length
      ? resolvedBackCoverLabel
      : (pages[currentStop]?.label ?? pages[0].label);

  return (
    <div
      className="album3d"
      style={{ aspectRatio: `${viewportAspect.toFixed(4)} / 1` }}
      role="region"
      aria-label={resolvedAriaLabel}
    >
      <div className="album3d__shadow" aria-hidden="true" />

      <div
        ref={viewportRef}
        className={`album3d__viewport${isScrubbing ? ' is-scrubbing' : ''}`}
        tabIndex={0}
        role="application"
        aria-label={t(
          `${resolvedAriaLabel}. ${activeLabel} (${currentStop + 1} из ${totalStops}). Кликните или потяните лист, чтобы перелистнуть`,
          `${resolvedAriaLabel}. ${activeLabel} (${currentStop + 1} of ${totalStops}). Click or drag a sheet to turn`,
        )}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        onPointerCancel={handlePointerCancel}
        onKeyDown={handleKeyDown}
      >
        {glActive && <canvas ref={canvasRef} className="album3d__canvas" />}
      </div>
    </div>
  );
}
