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
import './Paperback3D.css';

interface Paperback3DProps {
  frontSrc: string;
  backSrc: string;
  /** Book aspect ratio width / height (defaults to 0.70 for 1960s Studio Vista Pictureback) */
  aspect?: number;
  /** Spine cloth/paper RGB [0..1] */
  spineColor?: [number, number, number];
  /** Aged paperback page block RGB [0..1] */
  paperColor?: [number, number, number];
  ariaLabel?: string;
}

const VERT_SRC = `
precision mediump float;

attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec2 aUV;
attribute float aKind; // 0 = front cover, 1 = back cover, 2 = curved spine, 3 = striated paper block

uniform mat4 uMVP;
uniform mat4 uModel;

varying vec3 vNorm;
varying vec2 vUV;
varying float vKind;
varying vec3 vLocal;

void main() {
  vUV = aUV;
  vKind = aKind;
  vLocal = aPos;
  vNorm = normalize(mat3(uModel) * aNorm);
  gl_Position = uMVP * vec4(aPos, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;

uniform sampler2D uFrontTex;
uniform sampler2D uBackTex;
uniform vec3 uSpineColor;
uniform vec3 uPaperColor;

varying vec3 vNorm;
varying vec2 vUV;
varying float vKind;
varying vec3 vLocal;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.1);
  return fract(p.x * p.y);
}

void main() {
  vec3 n = normalize(vNorm);
  if (!gl_FrontFacing) n = -n;
  vec3 lightDir = normalize(vec3(-0.32, 0.44, 0.86));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  float ndl = max(dot(n, lightDir), 0.0);
  vec3 halfV = normalize(lightDir + viewDir);
  float spec = pow(max(dot(n, halfV), 0.0), 28.0);

  vec3 col;
  if (vKind < 0.5) {
    // Front paperback cover: subtle rounded outer corner softness + spine hinge groove
    col = texture2D(uFrontTex, vUV).rgb;
    float crease = 1.0 - 0.14 * exp(-pow((vUV.x - 0.042) * 58.0, 2.0));
    float edgeR = smoothstep(0.0, 0.015, 1.0 - vUV.x);
    float edgeTB = smoothstep(0.0, 0.012, vUV.y) * smoothstep(0.0, 0.012, 1.0 - vUV.y);
    float bevel = 0.94 + 0.06 * edgeR * edgeTB;
    col = col * crease * bevel * (0.72 + 0.30 * ndl) + vec3(0.045 * spec);
  } else if (vKind < 1.5) {
    // Back paperback cover
    col = texture2D(uBackTex, vUV).rgb;
    float crease = 1.0 - 0.14 * exp(-pow((vUV.x - 0.958) * 58.0, 2.0));
    float edgeL = smoothstep(0.0, 0.015, vUV.x);
    float edgeTB = smoothstep(0.0, 0.012, vUV.y) * smoothstep(0.0, 0.012, 1.0 - vUV.y);
    float bevel = 0.94 + 0.06 * edgeL * edgeTB;
    col = col * crease * bevel * (0.72 + 0.30 * ndl) + vec3(0.045 * spec);
  } else if (vKind < 2.5) {
    // Curved paperback spine with subtle paper fiber & crease wear
    float grain = (hash21(floor(vUV * vec2(60.0, 240.0))) - 0.5) * 0.05;
    float wear = 0.06 * exp(-pow((vUV.x - 0.12) * 14.0, 2.0)) + 0.06 * exp(-pow((vUV.x - 0.88) * 14.0, 2.0));
    col = (uSpineColor + vec3(wear + grain)) * (0.62 + 0.42 * ndl) + vec3(0.05 * spec);
  } else {
    // Flush vintage paperback striated page block (dense fine paper layers)
    float layers = sin(vLocal.z * 540.0 + sin(vLocal.y * 24.0) * 0.9);
    float grain = (hash21(floor(vLocal.xy * 180.0)) - 0.5) * 0.04;
    col = uPaperColor * (0.91 + 0.065 * layers + grain) * (0.66 + 0.36 * ndl);
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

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

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) * 0.5;
}

/**
 * Builds a physically realistic 1960s Pictureback paperback mesh:
 * - Smooth 16-segment cylindrical rounded spine wrapping from +Z front to -Z back
 * - Subtle softcover flex curve near the spine hinge
 * - Slightly rounded outer top-right / bottom-right paperback corners
 * - Flush, gently convex striated vintage page block on +X, +Y, -Y
 */
function buildPaperbackMesh(bookW: number, bookH: number, bookT: number): Float32Array {
  const out: number[] = [];
  const halfW = bookW * 0.5;
  const halfH = bookH * 0.5;
  const halfT = bookT * 0.5;
  const spineR = halfT;
  const spineCenterX = -halfW + spineR;

  const pushTri = (
    a: [number, number, number],
    na: [number, number, number],
    uva: [number, number],
    b: [number, number, number],
    nb: [number, number, number],
    uvb: [number, number],
    c: [number, number, number],
    nc: [number, number, number],
    uvc: [number, number],
    kind: number,
  ) => {
    out.push(
      a[0], a[1], a[2], na[0], na[1], na[2], uva[0], uva[1], kind,
      b[0], b[1], b[2], nb[0], nb[1], nb[2], uvb[0], uvb[1], kind,
      c[0], c[1], c[2], nc[0], nc[1], nc[2], uvc[0], uvc[1], kind,
    );
  };

  const pushQuad = (
    a: [number, number, number],
    na: [number, number, number],
    uva: [number, number],
    b: [number, number, number],
    nb: [number, number, number],
    uvb: [number, number],
    c: [number, number, number],
    nc: [number, number, number],
    uvc: [number, number],
    d: [number, number, number],
    nd: [number, number, number],
    uvd: [number, number],
    kind: number,
  ) => {
    pushTri(a, na, uva, b, nb, uvb, c, nc, uvc, kind);
    pushTri(a, na, uva, c, nc, uvc, d, nd, uvd, kind);
  };

  // Subtle organic paperback surface bulge + slight rounded outer edge taper
  const coverZ = (u: number, v: number, sign: 1 | -1) => {
    const bulge = 0.0032 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
    const outerRound = u > 0.94 ? -0.0022 * Math.pow((u - 0.94) / 0.06, 2) : 0;
    return sign * (halfT + bulge + outerRound);
  };

  // 1) Front cover (+Z) and Back cover (-Z) subdivided grid for authentic paperback contour
  const cols = 14;
  const rows = 14;
  const xStart = spineCenterX;
  const xEnd = halfW;

  for (const side of [1, -1] as const) {
    const kind = side === 1 ? 0 : 1;
    for (let r = 0; r < rows; r += 1) {
      const v0 = r / rows;
      const v1 = (r + 1) / rows;
      const y0 = -halfH + v0 * bookH;
      const y1 = -halfH + v1 * bookH;
      for (let c = 0; c < cols; c += 1) {
        const u0 = c / cols;
        const u1 = (c + 1) / cols;
        const x0 = xStart + u0 * (xEnd - xStart);
        const x1 = xStart + u1 * (xEnd - xStart);

        const z00 = coverZ(u0, v0, side);
        const z10 = coverZ(u1, v0, side);
        const z11 = coverZ(u1, v1, side);
        const z01 = coverZ(u0, v1, side);

        // Soft bevel normal near outer edge
        const nx0 = u0 > 0.94 ? side * 0.25 : 0;
        const nx1 = u1 > 0.94 ? side * 0.35 : 0;
        const n0: [number, number, number] = [nx0 * side, 0, side];
        const n1: [number, number, number] = [nx1 * side, 0, side];

        if (side === 1) {
          pushQuad(
            [x0, y0, z00], n0, [u0, 1 - v0],
            [x1, y0, z10], n1, [u1, 1 - v0],
            [x1, y1, z11], n1, [u1, 1 - v1],
            [x0, y1, z01], n0, [u0, 1 - v1],
            kind,
          );
        } else {
          // Back cover reads upright left-to-right when rotated 180 deg around Y
          pushQuad(
            [x1, y0, z10], n1, [1 - u1, 1 - v0],
            [x0, y0, z00], n0, [1 - u0, 1 - v0],
            [x0, y1, z01], n0, [1 - u0, 1 - v1],
            [x1, y1, z11], n1, [1 - u1, 1 - v1],
            kind,
          );
        }
      }
    }
  }

  // 2) Smooth 16-segment cylindrical rounded paperback spine on -X
  const spineSegs = 16;
  for (let i = 0; i < spineSegs; i += 1) {
    const t0 = i / spineSegs;
    const t1 = (i + 1) / spineSegs;
    // Angle from +PI/2 (+Z front) through PI (-X spine apex) to 3*PI/2 (-Z back)
    const a0 = Math.PI * 0.5 + t0 * Math.PI;
    const a1 = Math.PI * 0.5 + t1 * Math.PI;
    const x0 = spineCenterX + Math.cos(a0) * spineR;
    const z0 = Math.sin(a0) * spineR;
    const x1 = spineCenterX + Math.cos(a1) * spineR;
    const z1 = Math.sin(a1) * spineR;
    const n0: [number, number, number] = [Math.cos(a0), 0, Math.sin(a0)];
    const n1: [number, number, number] = [Math.cos(a1), 0, Math.sin(a1)];

    pushQuad(
      [x0, -halfH, z0], n0, [t0, 1],
      [x1, -halfH, z1], n1, [t1, 1],
      [x1, halfH, z1], n1, [t1, 0],
      [x0, halfH, z0], n0, [t0, 0],
      2,
    );

    // Top and bottom rounded spine caps
    pushTri(
      [spineCenterX, halfH, 0], [0, 1, 0], [0.5, 0],
      [x0, halfH, z0], [0, 1, 0], [t0, 0],
      [x1, halfH, z1], [0, 1, 0], [t1, 0],
      3,
    );
    pushTri(
      [spineCenterX, -halfH, 0], [0, -1, 0], [0.5, 1],
      [x1, -halfH, z1], [0, -1, 0], [t1, 1],
      [x0, -halfH, z0], [0, -1, 0], [t0, 1],
      3,
    );
  }

  // 3) Flush vintage striated page block on right fore-edge (+X), top (+Y), and bottom (-Y)
  const inset = 0.002;
  const pageHalfT = halfT - 0.0022;
  // Right fore-edge with very subtle organic convexity across Z
  const zSegs = 6;
  for (let i = 0; i < zSegs; i += 1) {
    const f0 = -1 + (2 * i) / zSegs;
    const f1 = -1 + (2 * (i + 1)) / zSegs;
    const z0 = f0 * pageHalfT;
    const z1 = f1 * pageHalfT;
    const bulge0 = 0.003 * (1 - f0 * f0);
    const bulge1 = 0.003 * (1 - f1 * f1);
    const px0 = halfW - inset + bulge0;
    const px1 = halfW - inset + bulge1;
    pushQuad(
      [px0, -halfH + inset, z0], [1, 0, f0 * 0.25], [0, 1],
      [px0, halfH - inset, z0], [1, 0, f0 * 0.25], [0, 0],
      [px1, halfH - inset, z1], [1, 0, f1 * 0.25], [1, 0],
      [px1, -halfH + inset, z1], [1, 0, f1 * 0.25], [1, 1],
      3,
    );
  }

  // Top & Bottom page block edges
  pushQuad(
    [spineCenterX, halfH - inset, pageHalfT], [0, 1, 0], [0, 0],
    [halfW - inset, halfH - inset, pageHalfT], [0, 1, 0], [1, 0],
    [halfW - inset, halfH - inset, -pageHalfT], [0, 1, 0], [1, 1],
    [spineCenterX, halfH - inset, -pageHalfT], [0, 1, 0], [0, 1],
    3,
  );
  pushQuad(
    [spineCenterX, -halfH + inset, -pageHalfT], [0, -1, 0], [0, 0],
    [halfW - inset, -halfH + inset, -pageHalfT], [0, -1, 0], [1, 0],
    [halfW - inset, -halfH + inset, pageHalfT], [0, -1, 0], [1, 1],
    [spineCenterX, -halfH + inset, pageHalfT], [0, -1, 0], [0, 1],
    3,
  );

  return new Float32Array(out);
}

export function Paperback3D({
  frontSrc,
  backSrc,
  aspect = 0.7,
  spineColor = [0.13, 0.13, 0.13],
  paperColor = [0.86, 0.83, 0.76],
  ariaLabel,
}: Paperback3DProps) {
  const { t } = useLanguage();
  const resolvedAriaLabel =
    ariaLabel ?? t('Интерактивная 3D-книга в мягком переплёте', 'Interactive 3D paperback book');
  const [isBack, setIsBack] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const glActive = useWebGLActive(viewportRef);
  const rafRef = useRef<number | null>(null);
  const requestDrawRef = useRef<() => void>(() => {});

  const stRef = useRef({
    yaw: 0,
    targetYaw: 0,
    anim: null as null | { from: number; to: number; start: number; dur: number },
    rotX: 0,
    rotY: 0,
    targetRotX: 0,
    targetRotY: 0,
    pointerDown: false,
    downX: 0,
    dragStartYaw: 0,
    moved: false,
  });

  const flipBook = useCallback((dir: 1 | -1 = 1) => {
    const st = stRef.current;
    const base = st.anim ? st.anim.to : st.targetYaw;
    const to = base + dir * Math.PI;
    const nextBack = Math.abs(Math.round(to / Math.PI)) % 2 === 1;
    st.targetYaw = to;
    st.anim = {
      from: st.yaw,
      to,
      start: performance.now(),
      dur: 860,
    };
    setIsBack(nextBack);
    requestDrawRef.current();
  }, []);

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

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    const bookH = 1.0;
    const bookW = bookH * aspect;
    const bookT = 0.088; // Authentic ~14mm paperback proportion relative to 185mm height
    const meshData = buildPaperbackMesh(bookW, bookH, bookT);
    const vertCount = meshData.length / 9;

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, meshData, gl.STATIC_DRAW);

    const make1x1 = (rgba: [number, number, number, number]) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
      return t;
    };

    let frontTex = make1x1([36, 36, 36, 255]);
    let backTex = make1x1([180, 174, 162, 255]);
    let cancelled = false;

    const loadTex = (src: string, onReady: (tex: WebGLTexture) => void) => {
      const img = new Image();
      img.decoding = 'async';
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const done = () => {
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
        if (typeof img.decode === 'function') img.decode().then(done, done);
        else done();
      };
      img.src = src;
    };

    loadTex(frontSrc, (t) => {
      if (frontTex) gl.deleteTexture(frontTex);
      frontTex = t;
    });
    loadTex(backSrc, (t) => {
      if (backTex) gl.deleteTexture(backTex);
      backTex = t;
    });

    const loc = {
      aPos: gl.getAttribLocation(prog, 'aPos'),
      aNorm: gl.getAttribLocation(prog, 'aNorm'),
      aUV: gl.getAttribLocation(prog, 'aUV'),
      aKind: gl.getAttribLocation(prog, 'aKind'),
      uMVP: gl.getUniformLocation(prog, 'uMVP'),
      uModel: gl.getUniformLocation(prog, 'uModel'),
      uFrontTex: gl.getUniformLocation(prog, 'uFrontTex'),
      uBackTex: gl.getUniformLocation(prog, 'uBackTex'),
      uSpineColor: gl.getUniformLocation(prog, 'uSpineColor'),
      uPaperColor: gl.getUniformLocation(prog, 'uPaperColor'),
    };

    const render = (now: number) => {
      rafRef.current = null;
      const st = stRef.current;
      let more = false;

      if (st.anim) {
        const t = Math.min(1, Math.max(0, (now - st.anim.start) / st.anim.dur));
        st.yaw = st.anim.from + (st.anim.to - st.anim.from) * easeInOutSine(t);
        if (t >= 1) {
          st.yaw = st.anim.to;
          st.anim = null;
        } else {
          more = true;
        }
      }

      st.rotX += (st.targetRotX - st.rotX) * 0.14;
      st.rotY += (st.targetRotY - st.rotY) * 0.14;
      if (Math.abs(st.targetRotX - st.rotX) > 0.0005 || Math.abs(st.targetRotY - st.rotY) > 0.0005) {
        more = true;
      } else {
        st.rotX = st.targetRotX;
        st.rotY = st.targetRotY;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);

      const proj = mat4Perspective((24 * Math.PI) / 180, canvas.width / Math.max(1, canvas.height), 0.1, 20);
      const view = mat4Translate(0, 0, -3.15);
      const model = mat4Multiply(mat4RotateX(st.rotX), mat4RotateY(st.rotY + st.yaw));
      const mvp = mat4Multiply(proj, mat4Multiply(view, model));

      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      const stride = 9 * 4;
      gl.enableVertexAttribArray(loc.aPos);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(loc.aNorm);
      gl.vertexAttribPointer(loc.aNorm, 3, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(loc.aUV);
      gl.vertexAttribPointer(loc.aUV, 2, gl.FLOAT, false, stride, 6 * 4);
      gl.enableVertexAttribArray(loc.aKind);
      gl.vertexAttribPointer(loc.aKind, 1, gl.FLOAT, false, stride, 8 * 4);

      gl.uniformMatrix4fv(loc.uMVP, false, mvp);
      gl.uniformMatrix4fv(loc.uModel, false, model);
      gl.uniform3f(loc.uSpineColor, spineColor[0], spineColor[1], spineColor[2]);
      gl.uniform3f(loc.uPaperColor, paperColor[0], paperColor[1], paperColor[2]);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, frontTex);
      gl.uniform1i(loc.uFrontTex, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, backTex);
      gl.uniform1i(loc.uBackTex, 1);

      gl.drawArrays(gl.TRIANGLES, 0, vertCount);

      if (more) rafRef.current = requestAnimationFrame(render);
    };

    requestDrawRef.current = () => {
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(render);
    };

    requestDrawRef.current();
    const ro = new ResizeObserver(() => requestDrawRef.current());
    ro.observe(viewport);

    return () => {
      cancelled = true;
      ro.disconnect();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (frontTex) gl.deleteTexture(frontTex);
      if (backTex) gl.deleteTexture(backTex);
      if (vbo) gl.deleteBuffer(vbo);
      gl.deleteProgram(prog);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [glActive, frontSrc, backSrc, aspect, spineColor, paperColor]);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const st = stRef.current;
    st.pointerDown = true;
    st.anim = null;
    st.downX = e.clientX;
    st.dragStartYaw = st.yaw;
    st.moved = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    const st = stRef.current;

    st.targetRotY = nx * 0.055;
    st.targetRotX = ny * 0.04;

    if (st.pointerDown) {
      const dx = e.clientX - st.downX;
      if (Math.abs(dx) > 6) {
        st.moved = true;
        setIsDragging(true);
      }
      if (st.moved) {
        st.yaw = st.dragStartYaw + (dx / Math.max(160, rect.width)) * Math.PI * 1.25;
      }
    }
    requestDrawRef.current();
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const st = stRef.current;
    if (!st.pointerDown) return;
    st.pointerDown = false;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (st.moved) {
      const snappedIdx = Math.round(st.yaw / Math.PI);
      const snapped = snappedIdx * Math.PI;
      st.targetYaw = snapped;
      st.anim = { from: st.yaw, to: snapped, start: performance.now(), dur: 460 };
      setIsBack(Math.abs(snappedIdx) % 2 === 1);
      requestDrawRef.current();
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      flipBook(relX >= 0.5 ? 1 : -1);
    }
  };

  const onPointerLeave = () => {
    const st = stRef.current;
    st.targetRotX = 0;
    st.targetRotY = 0;
    requestDrawRef.current();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      flipBook(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      flipBook(-1);
    }
  };

  return (
    <div
      className="paperback3d"
      style={{ aspectRatio: `${aspect.toFixed(4)} / 1` }}
      role="region"
      aria-label={resolvedAriaLabel}
    >
      <div className="paperback3d__shadow" aria-hidden="true" />
      <div
        ref={viewportRef}
        className={`paperback3d__viewport${isDragging ? ' is-dragging' : ''}`}
        tabIndex={0}
        role="button"
        aria-label={t(
          `${resolvedAriaLabel}. ${isBack ? 'Задняя обложка' : 'Передняя обложка'}. Кликните или потяните, чтобы перевернуть`,
          `${resolvedAriaLabel}. ${isBack ? 'Back cover' : 'Front cover'}. Click or drag to flip`,
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerLeave}
        onKeyDown={onKeyDown}
      >
        {glActive && <canvas ref={canvasRef} className="paperback3d__canvas" />}
      </div>
    </div>
  );
}
