import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useNearViewport } from '../hooks/useNearViewport';
import { useWebGLActive } from '../hooks/useWebGLActive';
import { useLanguage } from '../i18n/LanguageContext';
import './HeightMapTilt.css';

interface HeightMapTiltProps {
  imageSrc: string;
  depthSrc: string;
  alt: string;
  aspectRatio?: number;
  maxRotateY?: number;
  maxRotateX?: number;
  depthStrength?: number;
  expanded?: boolean;
  onToggleExpand?: () => void;
  className?: string;
}

const VERTEX_SHADER_SRC = `
  attribute vec2 aPosition;
  varying vec2 vUv;
  void main() {
    vUv = aPosition * 0.5 + 0.5;
    vUv.y = 1.0 - vUv.y;
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER_SRC = `
  precision mediump float;

  uniform sampler2D uImage;
  uniform sampler2D uDepth;
  uniform vec2 uTilt;
  uniform float uDepthStrength;
  uniform vec2 uTexelSize;

  varying vec2 vUv;

  void main() {
    // Iterative relief parallax using the grayscale height map
    vec2 uv = vUv;
    vec2 shift = vec2(uTilt.x, -uTilt.y) * uDepthStrength;
    float h = 0.5;

    for (int i = 0; i < 5; i++) {
      h = texture2D(uDepth, clamp(uv, 0.001, 0.999)).r;
      vec2 targetUv = vUv - shift * (h - 0.52);
      uv = mix(uv, targetUv, 0.55);
    }

    vec4 color = texture2D(uImage, clamp(uv, 0.0005, 0.9995));
    if (color.a < 0.01) {
      gl_FragColor = vec4(0.0);
      return;
    }

    // Subtle height-map normal raking light
    vec2 stepUv = uTexelSize * 3.0;
    float hL = texture2D(uDepth, clamp(uv - vec2(stepUv.x, 0.0), 0.001, 0.999)).r;
    float hR = texture2D(uDepth, clamp(uv + vec2(stepUv.x, 0.0), 0.001, 0.999)).r;
    float hU = texture2D(uDepth, clamp(uv - vec2(0.0, stepUv.y), 0.001, 0.999)).r;
    float hD = texture2D(uDepth, clamp(uv + vec2(0.0, stepUv.y), 0.001, 0.999)).r;

    vec3 normal = normalize(vec3((hL - hR) * 2.4, (hU - hD) * 2.4, 1.0));
    vec3 lightDir = normalize(vec3(uTilt.x * 0.85 + 0.12, -uTilt.y * 0.85 + 0.18, 1.55));
    vec3 viewDir = vec3(0.0, 0.0, 1.0);
    vec3 halfVec = normalize(lightDir + viewDir);

    float ndl = clamp(dot(normal, lightDir), 0.0, 1.0);
    float diffuse = mix(0.94, 1.065, ndl);
    float spec = pow(max(dot(normal, halfVec), 0.0), 24.0) * 0.045;

    vec3 litRgb = clamp(color.rgb * diffuse + vec3(spec * 1.0, spec * 0.95, spec * 0.85), 0.0, 1.0);
    gl_FragColor = vec4(litRgb * color.a, color.a);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function createTexture(gl: WebGLRenderingContext, img: HTMLImageElement): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  return tex;
}

export function HeightMapTilt({
  imageSrc,
  depthSrc,
  alt,
  aspectRatio = 1.6,
  maxRotateY = 7,
  maxRotateX = 5.5,
  depthStrength = 0.026,
  expanded = false,
  onToggleExpand,
  className = '',
}: HeightMapTiltProps) {
  const { t } = useLanguage();
  const [webglReady, setWebglReady] = useState(false);
  const [isPressed, setIsPressed] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const planeRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glActive = useWebGLActive(rootRef, '900px 0px 900px 0px', 'initial');
  const imgReady = useNearViewport(rootRef, {
    rootMargin: '700px 0px 700px 0px',
    waitForHero: 'initial',
    once: true,
  });

  const targetTiltRef = useRef({ x: 0, y: 0 });
  const smoothTiltRef = useRef({ x: 0, y: 0 });
  const expandedRef = useRef(expanded);
  const scheduleTickRef = useRef<(() => void) | null>(null);
  const drawGlRef = useRef<((tx: number, ty: number) => void) | null>(null);

  // Smoothly flatten tilt back to neutral (0, 0) whenever expanding to large view
  useEffect(() => {
    expandedRef.current = expanded;
    if (expanded) {
      targetTiltRef.current = { x: 0, y: 0 };
      scheduleTickRef.current?.();
    }
  }, [expanded]);

  // Pointer-driven CSS 3D tilt (active regardless of WebGL context state)
  useEffect(() => {
    const root = rootRef.current;
    const plane = planeRef.current;
    const shadow = shadowRef.current;
    if (!root || !plane) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;

    /** On-demand rAF loop: stops cleanly once tilt settles so scrolling has 0 GPU overhead */
    const tick = () => {
      rafId = 0;
      const target = targetTiltRef.current;
      const smooth = smoothTiltRef.current;
      const dx = target.x - smooth.x;
      const dy = target.y - smooth.y;

      const lerp = expandedRef.current ? 0.14 : 0.2;
      smooth.x += dx * lerp;
      smooth.y += dy * lerp;

      if (!reducedMotion) {
        const rotY = smooth.x * maxRotateY;
        const rotX = -smooth.y * maxRotateX;
        plane.style.transform = `perspective(1200px) rotateX(${rotX.toFixed(3)}deg) rotateY(${rotY.toFixed(3)}deg)`;

        if (shadow) {
          const shX = (-smooth.x * 5).toFixed(1);
          const shY = (12 + smooth.y * 4).toFixed(1);
          shadow.style.transform = `translate3d(${shX}px, ${shY}px, 0)`;
        }
      }

      drawGlRef.current?.(smooth.x, smooth.y);

      if (Math.abs(target.x - smooth.x) > 0.0008 || Math.abs(target.y - smooth.y) > 0.0008) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        smooth.x = target.x;
        smooth.y = target.y;
        if (!reducedMotion && target.x === 0 && target.y === 0) {
          plane.style.transform = '';
          if (shadow) shadow.style.transform = 'translate3d(0, 14px, 0)';
        }
        drawGlRef.current?.(smooth.x, smooth.y);
      }
    };

    const scheduleTick = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    scheduleTickRef.current = scheduleTick;

    const handlePointerMove = (e: PointerEvent) => {
      if (reducedMotion || expandedRef.current) return;
      const rect = root.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / (rect.width * 0.5)));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / (rect.height * 0.5)));
      targetTiltRef.current = { x: nx, y: ny };
      scheduleTick();
    };

    const handlePointerLeave = () => {
      targetTiltRef.current = { x: 0, y: 0 };
      setIsPressed(false);
      scheduleTick();
    };

    root.addEventListener('pointermove', handlePointerMove, { passive: true });
    root.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      scheduleTickRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      root.removeEventListener('pointermove', handlePointerMove);
      root.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [maxRotateX, maxRotateY]);

  // Viewport-gated WebGL relief parallax lifecycle (releases context cleanly via WEBGL_lose_context)
  useEffect(() => {
    if (!glActive) {
      setWebglReady(false);
      drawGlRef.current = null;
      return;
    }

    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let cancelled = false;
    let gl: WebGLRenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let imgTex: WebGLTexture | null = null;
    let depthTex: WebGLTexture | null = null;
    let vertexBuffer: WebGLBuffer | null = null;
    let uTiltLoc: WebGLUniformLocation | null = null;
    let uDepthStrengthLoc: WebGLUniformLocation | null = null;
    let uTexelSizeLoc: WebGLUniformLocation | null = null;
    let depthWidth = 1024;
    let depthHeight = 640;
    let isGlReady = false;

    const resizeCanvas = () => {
      if (!canvas || !gl) return;
      const w = root.clientWidth;
      const h = root.clientHeight;
      if (w <= 0 || h <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.round(w * dpr);
      const nextH = Math.round(h * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const drawGl = (tx: number, ty: number) => {
      if (!gl || !isGlReady || !program || gl.isContextLost()) return;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform2f(uTiltLoc, tx, ty);
      gl.uniform1f(uDepthStrengthLoc, reducedMotion ? 0 : depthStrength);
      gl.uniform2f(uTexelSizeLoc, 1 / depthWidth, 1 / depthHeight);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const initWebGL = async () => {
      const ctx = canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
      });
      if (!ctx) return;

      const vs = compileShader(ctx, ctx.VERTEX_SHADER, VERTEX_SHADER_SRC);
      const fs = compileShader(ctx, ctx.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      if (!vs || !fs) {
        if (vs) ctx.deleteShader(vs);
        if (fs) ctx.deleteShader(fs);
        return;
      }

      const prog = ctx.createProgram();
      if (!prog) {
        ctx.deleteShader(vs);
        ctx.deleteShader(fs);
        return;
      }
      ctx.attachShader(prog, vs);
      ctx.attachShader(prog, fs);
      ctx.linkProgram(prog);
      ctx.deleteShader(vs);
      ctx.deleteShader(fs);
      if (!ctx.getProgramParameter(prog, ctx.LINK_STATUS)) {
        ctx.deleteProgram(prog);
        return;
      }

      gl = ctx;
      program = prog;

      try {
        const [colorImg, depthImg] = await Promise.all([
          loadImage(imageSrc),
          loadImage(depthSrc),
        ]);
        if (cancelled || gl.isContextLost()) return;

        depthWidth = depthImg.naturalWidth || 1024;
        depthHeight = depthImg.naturalHeight || 640;

        vertexBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
          gl.STATIC_DRAW,
        );

        const posLoc = gl.getAttribLocation(program, 'aPosition');
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

        gl.useProgram(program);
        gl.activeTexture(gl.TEXTURE0);
        imgTex = createTexture(gl, colorImg);
        gl.uniform1i(gl.getUniformLocation(program, 'uImage'), 0);

        gl.activeTexture(gl.TEXTURE1);
        depthTex = createTexture(gl, depthImg);
        gl.uniform1i(gl.getUniformLocation(program, 'uDepth'), 1);

        uTiltLoc = gl.getUniformLocation(program, 'uTilt');
        uDepthStrengthLoc = gl.getUniformLocation(program, 'uDepthStrength');
        uTexelSizeLoc = gl.getUniformLocation(program, 'uTexelSize');

        isGlReady = true;
        drawGlRef.current = drawGl;
        resizeCanvas();
        drawGl(smoothTiltRef.current.x, smoothTiltRef.current.y);
        setWebglReady(true);
      } catch {
        // Fallback <img> remains visible if textures fail to load
      }
    };

    void initWebGL();

    let roTimer = 0;
    const ro = new ResizeObserver(() => {
      if (!isGlReady) return;
      // Debounce resize slightly so FLIP expand/collapse runs purely on GPU without mid-flight canvas reallocation
      window.clearTimeout(roTimer);
      roTimer = window.setTimeout(() => {
        resizeCanvas();
        drawGl(smoothTiltRef.current.x, smoothTiltRef.current.y);
      }, 140);
    });
    ro.observe(root);

    return () => {
      cancelled = true;
      drawGlRef.current = null;
      setWebglReady(false);
      window.clearTimeout(roTimer);
      ro.disconnect();
      if (gl) {
        if (imgTex) gl.deleteTexture(imgTex);
        if (depthTex) gl.deleteTexture(depthTex);
        if (vertexBuffer) gl.deleteBuffer(vertexBuffer);
        if (program) gl.deleteProgram(program);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    };
  }, [glActive, imageSrc, depthSrc, depthStrength]);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!onToggleExpand) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onToggleExpand();
    }
  };

  return (
    <div
      ref={rootRef}
      role={onToggleExpand ? 'button' : undefined}
      tabIndex={onToggleExpand ? 0 : undefined}
      aria-expanded={onToggleExpand ? expanded : undefined}
      aria-label={
        onToggleExpand
          ? expanded
            ? t(`${alt} — свернуть обратно`, `${alt} — collapse`)
            : t(`${alt} — раскрыть на всю ширину`, `${alt} — expand to full width`)
          : undefined
      }
      className={`height-tilt${expanded ? ' is-expanded' : ''}${isPressed ? ' is-pressed' : ''}${className ? ` ${className}` : ''}`}
      style={{ aspectRatio: String(aspectRatio) }}
      onPointerDown={() => onToggleExpand && setIsPressed(true)}
      onPointerUp={() => setIsPressed(false)}
      onPointerCancel={() => setIsPressed(false)}
      onClick={() => onToggleExpand?.()}
      onKeyDown={handleKeyDown}
    >
      <div className="height-tilt__press">
        <div ref={shadowRef} className="height-tilt__shadow" aria-hidden="true" />
        <div ref={planeRef} className="height-tilt__plane">
          <img
            src={imgReady ? imageSrc : undefined}
            alt={alt}
            className={`height-tilt__fallback${webglReady || !imgReady ? ' is-hidden' : ''}`}
            loading="lazy"
            decoding="async"
            draggable={false}
          />
          {glActive && (
            <canvas
              ref={canvasRef}
              className={`height-tilt__canvas${webglReady ? ' is-ready' : ''}`}
              aria-hidden="true"
            />
          )}
        </div>
      </div>
    </div>
  );
}
