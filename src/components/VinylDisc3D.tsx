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
import './VinylDisc3D.css';

interface VinylDisc3DProps {
  frontSrc: string;
  backSrc: string;
  discSrc: string;
  /** Cardboard sleeve edge RGB [0..1] */
  sleeveColor?: [number, number, number];
  ariaLabel?: string;
}

type VinylState = 0 | 1 | 2; // 0 = closed front cover, 1 = purple vinyl peeking out right, 2 = flipped 180 deg to back cover

const VERT = `
precision mediump float;

attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec2 aUV;

uniform mat4 uMVP;
uniform mat4 uModel;

varying vec3 vNorm;
varying vec2 vUV;

void main() {
  vUV = aUV;
  vNorm = normalize(mat3(uModel) * aNorm);
  gl_Position = uMVP * vec4(aPos, 1.0);
}
`;

const FRAG = `
precision mediump float;

uniform sampler2D uTex;
uniform float uUseTex;   // 0 = solid cardboard, 1 = opaque cover, 2 = transparent vinyl disc with groove sheen
uniform vec3 uColor;

varying vec3 vNorm;
varying vec2 vUV;

void main() {
  vec3 n = normalize(vNorm);
  if (!gl_FrontFacing) n = -n;
  vec3 lightDir = normalize(vec3(-0.30, 0.42, 0.86));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  float ndl = max(dot(n, lightDir), 0.0);
  vec3 halfV = normalize(lightDir + viewDir);
  float spec = pow(max(dot(n, halfV), 0.0), 36.0);

  if (uUseTex > 1.5) {
    vec4 tex = texture2D(uTex, vUV);
    if (tex.a < 0.04) discard;
    // Subtle anisotropic vinyl groove sheen across translucent purple disc
    vec2 center = vec2(-0.42, 0.5);
    vec2 rel = vUV - center;
    float ang = atan(rel.y, rel.x);
    float grooveSheen = pow(abs(sin(ang * 2.0 + 0.7)), 6.0) * 0.14;
    vec3 col = tex.rgb * (0.78 + 0.24 * ndl) + vec3(grooveSheen + 0.08 * spec);
    gl_FragColor = vec4(col * tex.a, tex.a);
    return;
  }

  vec3 base = uUseTex > 0.5 ? texture2D(uTex, vUV).rgb : uColor;
  float bevel = 1.0;
  if (uUseTex > 0.5) {
    float eL = smoothstep(0.0, 0.015, vUV.x);
    float eR = smoothstep(0.0, 0.015, 1.0 - vUV.x);
    float eT = smoothstep(0.0, 0.015, vUV.y);
    float eB = smoothstep(0.0, 0.015, 1.0 - vUV.y);
    bevel = 0.94 + 0.06 * (eL * eR * eT * eB);
  }
  vec3 col = base * bevel * (0.74 + 0.28 * ndl) + vec3(0.03 * spec);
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

function pushQuad(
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
    out.push(p[0], p[1], p[2], n[0], n[1], n[2], uv[0], uv[1]);
  }
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function VinylDisc3D({
  frontSrc,
  backSrc,
  discSrc,
  sleeveColor = [0.64, 0.59, 0.2],
  ariaLabel,
}: VinylDisc3DProps) {
  const { t } = useLanguage();
  const resolvedAriaLabel =
    ariaLabel ??
    t(
      'Интерактивная 3D-пластинка с выезжающим винилом',
      'Interactive 3D vinyl record with sliding disc',
    );
  const [step, setStep] = useState<VinylState>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const glActive = useWebGLActive(viewportRef);
  const rafRef = useRef<number | null>(null);
  const requestDrawRef = useRef<() => void>(() => {});

  const stRef = useRef({
    step: 0 as VinylState,
    slide: 0, // 0 = tucked inside sleeve, 1 = peeking out to Figma distance (~36% right)
    yaw: 0, // 0 = front, PI = back
    shiftX: 0, // centers single sleeve when closed, shifts slightly left when disc peeks out right
    anim: null as null | {
      fromSlide: number;
      toSlide: number;
      fromYaw: number;
      toYaw: number;
      fromShiftX: number;
      toShiftX: number;
      start: number;
      dur: number;
    },
    rotX: 0,
    rotY: 0,
    targetRotX: 0,
    targetRotY: 0,
  });

  const transitionTo = useCallback((next: VinylState) => {
    const st = stRef.current;
    st.step = next;
    setStep(next);

    const toSlide = next === 0 ? 0 : 1;
    const toYaw = next === 2 ? Math.PI : 0;
    // Center the silhouette nicely in each state (total width ~1.42 when disc peeks out to label)
    const toShiftX = next === 0 ? 0 : next === 1 ? -0.21 : 0.21;
    const dur = next === 2 || Math.abs(toYaw - st.yaw) > 0.5 ? 920 : 720;

    st.anim = {
      fromSlide: st.slide,
      toSlide,
      fromYaw: st.yaw,
      toYaw,
      fromShiftX: st.shiftX,
      toShiftX,
      start: performance.now(),
      dur,
    };
    requestDrawRef.current();
  }, []);

  const cycleStep = useCallback(
    (dir: 1 | -1 = 1) => {
      const cur = stRef.current.step;
      const next = (((cur + dir) % 3) + 3) % 3 as VinylState;
      transitionTo(next);
    },
    [transitionTo],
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

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    // Static VBOs for 3D square vinyl jacket (1.0 x 1.0 x 0.020) and peeking purple disc (0.53 x 0.94)
    const S = 0.5;
    const Z = 0.01;
    const makeBuf = (arr: number[]) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      return { buf: b, count: arr.length / 8 };
    };

    const frontArr: number[] = [];
    pushQuad(frontArr, [-S, -S, Z], [S, -S, Z], [S, S, Z], [-S, S, Z], [0, 0, 1]);
    const frontVBO = makeBuf(frontArr);

    const backArr: number[] = [];
    pushQuad(
      backArr,
      [S, -S, -Z],
      [-S, -S, -Z],
      [-S, S, -Z],
      [S, S, -Z],
      [0, 0, -1],
      [
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0],
      ],
    );
    const backVBO = makeBuf(backArr);

    // Closed left spine, top edge, bottom edge (right edge stays open as sleeve slit!)
    const edgesArr: number[] = [];
    pushQuad(edgesArr, [-S, S, -Z], [-S, -S, -Z], [-S, -S, Z], [-S, S, Z], [-1, 0, 0]);
    pushQuad(edgesArr, [-S, S, Z], [S, S, Z], [S, S, -Z], [-S, S, -Z], [0, 1, 0]);
    pushQuad(edgesArr, [-S, -S, -Z], [S, -S, -Z], [S, -S, Z], [-S, -S, Z], [0, -1, 0]);
    const edgesVBO = makeBuf(edgesArr);

    // Purple vinyl disc sitting inside sleeve slit at z = 0 (exact 560x1000 texture aspect 0.56; actual disc 96% height = 0.95)
    const dH = 0.495;
    const dW = dH * 2 * 0.56;
    const discArr: number[] = [];
    pushQuad(discArr, [0, -dH, 0], [dW, -dH, 0], [dW, dH, 0], [0, dH, 0], [0, 0, 1]);
    const discVBO = makeBuf(discArr);

    const make1x1 = (rgba: [number, number, number, number]) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
      return t;
    };

    let frontTex = make1x1([165, 152, 54, 255]);
    let backTex = make1x1([116, 134, 88, 255]);
    let discTex = make1x1([155, 65, 145, 0]);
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
    loadTex(discSrc, (t) => {
      if (discTex) gl.deleteTexture(discTex);
      discTex = t;
    });

    const loc = {
      aPos: gl.getAttribLocation(prog, 'aPos'),
      aNorm: gl.getAttribLocation(prog, 'aNorm'),
      aUV: gl.getAttribLocation(prog, 'aUV'),
      uMVP: gl.getUniformLocation(prog, 'uMVP'),
      uModel: gl.getUniformLocation(prog, 'uModel'),
      uTex: gl.getUniformLocation(prog, 'uTex'),
      uUseTex: gl.getUniformLocation(prog, 'uUseTex'),
      uColor: gl.getUniformLocation(prog, 'uColor'),
    };

    const drawBuf = (
      item: { buf: WebGLBuffer | null; count: number },
      mvp: Float32Array,
      model: Float32Array,
      useTex: number,
      tex: WebGLTexture | null,
    ) => {
      if (!item.buf) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, item.buf);
      const stride = 8 * 4;
      gl.enableVertexAttribArray(loc.aPos);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(loc.aNorm);
      gl.vertexAttribPointer(loc.aNorm, 3, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(loc.aUV);
      gl.vertexAttribPointer(loc.aUV, 2, gl.FLOAT, false, stride, 6 * 4);

      gl.uniformMatrix4fv(loc.uMVP, false, mvp);
      gl.uniformMatrix4fv(loc.uModel, false, model);
      gl.uniform1f(loc.uUseTex, useTex);
      gl.uniform3f(loc.uColor, sleeveColor[0], sleeveColor[1], sleeveColor[2]);
      if (tex) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(loc.uTex, 0);
      }
      gl.drawArrays(gl.TRIANGLES, 0, item.count);
    };

    const render = (now: number) => {
      rafRef.current = null;
      const st = stRef.current;
      let more = false;

      if (st.anim) {
        const rawT = Math.min(1, Math.max(0, (now - st.anim.start) / st.anim.dur));
        const e = easeInOutCubic(rawT);
        st.slide = st.anim.fromSlide + (st.anim.toSlide - st.anim.fromSlide) * e;
        st.yaw = st.anim.fromYaw + (st.anim.toYaw - st.anim.fromYaw) * e;
        st.shiftX = st.anim.fromShiftX + (st.anim.toShiftX - st.anim.fromShiftX) * e;
        if (rawT >= 1) {
          st.slide = st.anim.toSlide;
          st.yaw = st.anim.toYaw;
          st.shiftX = st.anim.toShiftX;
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
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      const proj = mat4Perspective((23 * Math.PI) / 180, canvas.width / Math.max(1, canvas.height), 0.1, 20);
      const view = mat4Translate(st.shiftX, 0, -3.15);
      const jacketModel = mat4Multiply(mat4RotateX(st.rotX), mat4RotateY(st.rotY + st.yaw));
      const jacketMvp = mat4Multiply(proj, mat4Multiply(view, jacketModel));

      gl.useProgram(prog);
      drawBuf(edgesVBO, jacketMvp, jacketModel, 0, null);
      drawBuf(frontVBO, jacketMvp, jacketModel, 1, frontTex);
      drawBuf(backVBO, jacketMvp, jacketModel, 1, backTex);

      // Draw sliding translucent purple vinyl disc only when emerging from sleeve slit
      if (st.slide > 0.004) {
        // At slide=0: disc right edge (+0.483) stays inside sleeve (+0.50);
        // at slide=1: texture left edge sits at +0.496 so the full green center label peeks out (matching Figma!)
        const discX = 0.06 + st.slide * 0.436;
        const discModel = mat4Multiply(jacketModel, mat4Translate(discX, 0, 0));
        const discMvp = mat4Multiply(proj, mat4Multiply(view, discModel));
        drawBuf(discVBO, discMvp, discModel, 2, discTex);
      }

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
      if (discTex) gl.deleteTexture(discTex);
      if (frontVBO.buf) gl.deleteBuffer(frontVBO.buf);
      if (backVBO.buf) gl.deleteBuffer(backVBO.buf);
      if (edgesVBO.buf) gl.deleteBuffer(edgesVBO.buf);
      if (discVBO.buf) gl.deleteBuffer(discVBO.buf);
      gl.deleteProgram(prog);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [glActive, frontSrc, backSrc, discSrc, sleeveColor]);

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    stRef.current.targetRotY = nx * 0.048;
    stRef.current.targetRotX = ny * 0.036;
    requestDrawRef.current();
  };

  const onPointerLeave = () => {
    stRef.current.targetRotX = 0;
    stRef.current.targetRotY = 0;
    requestDrawRef.current();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      cycleStep(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      cycleStep(-1);
    }
  };

  const stateLabel =
    step === 0
      ? t('Обложка альбома (1 из 3)', 'Album cover (1 of 3)')
      : step === 1
        ? t('Пластинка выдвинута (2 из 3)', 'Vinyl disc pulled out (2 of 3)')
        : t('Обратная сторона обложки (3 из 3)', 'Back cover (3 of 3)');

  return (
    <div className="vinyldisc3d" role="region" aria-label={resolvedAriaLabel}>
      <div className="vinyldisc3d__shadow" aria-hidden="true" />
      <div
        ref={viewportRef}
        className="vinyldisc3d__viewport"
        tabIndex={0}
        role="button"
        aria-label={t(
          `${resolvedAriaLabel}. ${stateLabel}. Кликните, чтобы переключить вид`,
          `${resolvedAriaLabel}. ${stateLabel}. Click to switch view`,
        )}
        onClick={() => cycleStep(1)}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onKeyDown={onKeyDown}
      >
        {glActive && <canvas ref={canvasRef} className="vinyldisc3d__canvas" />}
      </div>
    </div>
  );
}
