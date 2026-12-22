import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Lang } from '../i18n/LanguageContext';
import {
  createDefaultHyphaControls,
  hyphaBloomEase,
} from '../workers/hyphaCore';
import {
  getHyphaManifest,
  spawnHyphaLetterJob,
  type HyphaJobHandle,
  type ScaffoldLetterMeta,
} from './hyphaPool';

export type HyphaColorStop = [number[], number]; // [[r, g, b], stop0to1]
export type HyphaColorPalette = HyphaColorStop[];

export const HYPHA_BG_SWATCHES: readonly string[] = [
  '#C0C899',
  '#FDFE6E',
  '#FF7336',
  '#BC58CB',
  '#A38384',
  '#141414',
];

// Authentic 5-stop mushroom palettes extracted verbatim from main.2a44aa30.chunk.js (Ja)
export const HYPHA_PALETTES: readonly HyphaColorPalette[] = [
  [
    [[240, 240, 223], 0],
    [[240, 240, 223], 0.15],
    [[255, 115, 54], 0.4],
    [[240, 240, 223], 0.75],
    [[255, 115, 54], 1],
  ],
  [
    [[240, 240, 223], 0],
    [[240, 240, 223], 0.1],
    [[253, 254, 110], 0.15],
    [[188, 88, 203], 0.6],
    [[255, 115, 54], 1],
  ],
  [
    [[163, 131, 132], 0],
    [[192, 200, 153], 0.2],
    [[240, 240, 223], 0.4],
    [[253, 254, 110], 0.6],
    [[192, 200, 153], 0.8],
  ],
  [
    [[240, 240, 223], 0],
    [[163, 131, 132], 0.4],
    [[255, 115, 54], 0.7],
    [[188, 88, 203], 0.9],
    [[188, 88, 203], 1],
  ],
];

// Exact kerning tables extracted verbatim from main.2a44aa30.chunk.js (Na, Ca)
const K_WIDE = 0.2;
const K_MED = 1.2 / 9;
const K_HALF = (1.2 / 9) * 0.5;

function kernLeft(ch: string): number {
  switch (ch) {
    case 'A':
    case 'J':
    case 'T':
    case 'X':
      return K_HALF;
    case 'B':
    case 'D':
    case 'E':
    case 'F':
    case 'H':
    case 'M':
    case 'N':
    case 'P':
    case 'R':
      return K_WIDE;
    case 'C':
    case 'G':
    case 'I':
    case 'K':
    case 'L':
    case 'O':
    case 'Q':
    case 'S':
    case 'U':
    case 'Z':
      return K_MED;
    default:
      return 0;
  }
}

function kernRight(ch: string): number {
  switch (ch) {
    case 'A':
    case 'G':
    case 'L':
    case 'T':
    case 'X':
      return K_HALF;
    case 'B':
    case 'C':
    case 'D':
    case 'F':
    case 'I':
    case 'J':
    case 'K':
    case 'O':
    case 'P':
    case 'Q':
    case 'R':
    case 'S':
    case 'U':
    case 'Z':
      return K_MED;
    case 'E':
    case 'H':
    case 'M':
    case 'N':
      return K_WIDE;
    default:
      return 0;
  }
}

function randomNoiseScale(): [number, number, number] {
  const s = 50 + Math.random() * 110;
  return [s * 0.3, s * 0.4, s * 0.3];
}

// ============================================================================
// Baked Bloom Displacement Vertex Shader (Ashima snoise pre-baked in worker)
// ============================================================================

const BLOOM_VERTEX_PARS_GLSL = `
attribute vec3 aDispLo;
attribute vec3 aDispHi;
uniform float surfaceGrowthAge;
uniform float uGrowthScale;
uniform float uSurfaceMix;
varying vec3 hyphaDisplacement;
varying vec3 vHyphaWorldPos;
varying vec3 vHyphaNormal;
`;

const FRAG_PARS_GLSL = `
uniform float hyphaBumpScale;
uniform vec3 bumpNoiseScale;
uniform sampler2D noiseTexture;
uniform vec3 color1;
uniform vec3 color2;
uniform vec3 color3;
uniform vec3 color4;
uniform vec3 color5;
uniform float colorStop1;
uniform float colorStop2;
uniform float colorStop3;
uniform float colorStop4;
uniform float colorStop5;
varying vec3 hyphaDisplacement;
varying vec3 vHyphaWorldPos;
varying vec3 vHyphaNormal;

float valueNoise(in vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  vec2 uv = (i.xy + vec2(37.0, 17.0) * i.z) + f.xy;
  vec2 rg = texture2D(noiseTexture, (uv + 0.5) / 256.0, 0.0).yx;
  return mix(rg.x, rg.y, f.z);
}

vec2 dHdxy_fwd(vec3 worldPos) {
  float height = valueNoise(worldPos * bumpNoiseScale) * hyphaBumpScale;
  return vec2(dFdx(height), dFdy(height));
}

vec3 hyphaPerturbNormal(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy) {
  vec3 vSigmaX = vec3(dFdx(surf_pos.x), dFdx(surf_pos.y), dFdx(surf_pos.z));
  vec3 vSigmaY = vec3(dFdy(surf_pos.x), dFdy(surf_pos.y), dFdy(surf_pos.z));
  vec3 vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN);
  vec3 R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1);
  fDet *= (float(gl_FrontFacing) * 2.0 - 1.0);
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}

vec3 hyphaColorGradient(
  float d, vec3 c1, vec3 c2, vec3 c3, vec3 c4, vec3 c5,
  float s1, float s2, float s3, float s4, float s5
) {
  vec3 color = mix(c1, c2, smoothstep(s1, s2, d));
  color = mix(color, c3, smoothstep(s2, s3, d));
  color = mix(color, c4, smoothstep(s3, s4, d));
  color = mix(color, c5, smoothstep(s4, s5, d));
  return color;
}
`;

// ============================================================================
// Pure CPU-only caches (never share GPU textures across WebGLRenderer contexts)
// ============================================================================

let sharedNoisePixels: Uint8Array | null = null;

function createPerContextNoiseTexture(): THREE.DataTexture {
  if (!sharedNoisePixels) {
    const size = 256;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const o = (y * size + x) * 4;
        data[o] = (Math.random() * 255) | 0;
        data[o + 2] = (Math.random() * 255) | 0;
      }
    }
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const o = (y * size + x) * 4;
        const src = (((y - 17) & 255) * size + ((x - 37) & 255)) * 4;
        data[o + 1] = data[src];
        data[o + 3] = data[src + 2];
      }
    }
    sharedNoisePixels = data;
  }
  // Copy view into a fresh DataTexture owned strictly by this WebGLRenderer
  const tex = new THREE.DataTexture(sharedNoisePixels, 256, 256, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// Per-Letter 3D Entry
// ============================================================================

interface HyphaUniforms {
  surfaceGrowthAge: { value: number };
  uGrowthScale: { value: number };
  uSurfaceMix: { value: number };
  hyphaBumpScale: { value: number };
  bumpNoiseScale: { value: THREE.Vector3 };
  noiseTexture: { value: THREE.DataTexture };
  color1: { value: THREE.Color };
  color2: { value: THREE.Color };
  color3: { value: THREE.Color };
  color4: { value: THREE.Color };
  color5: { value: THREE.Color };
  colorStop1: { value: number };
  colorStop2: { value: number };
  colorStop3: { value: number };
  colorStop4: { value: number };
  colorStop5: { value: number };
}

interface LetterEntry {
  kind: 'letter';
  id: number;
  chr: string;
  meta: ScaffoldLetterMeta;
  group: THREE.Group;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhongMaterial>;
  lines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  uniforms: HyphaUniforms;
  job: HyphaJobHandle | null;
  stillGrowing: boolean;
  bloomProgress: number; // 0..1 eased on main thread once subdivided
  targetPos: THREE.Vector3;
  growthRatio: number;
}

function updateBufferAttr(
  geo: THREE.BufferGeometry,
  name: string,
  data: Float32Array,
  itemSize: number,
  exact: boolean,
): THREE.BufferAttribute {
  const existing = geo.getAttribute(name) as THREE.BufferAttribute | undefined;
  if (existing && existing.array.length >= data.length) {
    (existing.array as Float32Array).set(data);
    existing.clearUpdateRanges();
    existing.addUpdateRange(0, data.length);
    existing.needsUpdate = true;
    return existing;
  }
  const cap = exact
    ? data.length
    : existing
      ? Math.max(data.length, Math.ceil((existing.array.length * 1.5) / itemSize) * itemSize)
      : data.length;
  const backing = new Float32Array(cap);
  backing.set(data);
  const attr = new THREE.BufferAttribute(backing, itemSize);
  attr.setUsage(exact ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage);
  geo.setAttribute(name, attr);
  return attr;
}

function updateIndexAttr(
  geo: THREE.BufferGeometry,
  data: Uint32Array,
  exact: boolean,
): void {
  const existing = geo.index as THREE.BufferAttribute | null;
  if (existing && existing.array.length >= data.length) {
    (existing.array as Uint32Array).set(data);
    existing.clearUpdateRanges();
    existing.addUpdateRange(0, data.length);
    existing.needsUpdate = true;
    return;
  }
  const cap = exact
    ? data.length
    : existing
      ? Math.max(data.length, Math.ceil(existing.array.length * 1.5))
      : data.length;
  const backing = new Uint32Array(cap);
  backing.set(data);
  const attr = new THREE.BufferAttribute(backing, 1);
  attr.setUsage(exact ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage);
  geo.setIndex(attr);
}

interface SpaceEntry {
  kind: 'space';
  id: number;
}

type WordEntry = LetterEntry | SpaceEntry;

export interface HyphaSceneCallbacks {
  onStatusChange?: (status: { growing: boolean; progress: number; letterCount: number }) => void;
  onError?: (message: string) => void;
}

export interface HyphaSceneController {
  setText: (nextText: string) => void;
  regrow: () => void;
  setPaused: (paused: boolean) => void;
  setViewMode: (mode: 'surface' | 'filaments') => void;
  setPalette: (palette: HyphaColorPalette) => void;
  setBackground: (hex: string) => void;
  setMutation: (value: number) => void;
  setGrowth: (value: number) => void;
  setSurface: (value: number) => void;
  takeScreenshot: () => string;
  dispose: () => void;
}

export function createHyphaScene(
  container: HTMLElement,
  callbacks: HyphaSceneCallbacks = {},
  lang?: Lang,
): HyphaSceneController {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(new THREE.Color('#C0C899'), 1);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1, 200, 20000);
  camera.position.set(0, 0, 2800);

  const rootGroup = new THREE.Group();
  rootGroup.rotation.x = Math.PI / 2;
  scene.add(rootGroup);

  const hemiLight = new THREE.HemisphereLight(0xfffdf8, 0xbec7dc, 1.05);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
  keyLight.position.set(300, 500, 1200);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xeef2ff, 0.45);
  fillLight.position.set(-400, -300, 800);
  scene.add(fillLight);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enableZoom = false; // never hijack page scrolling
  controls.enablePan = false;
  controls.rotateSpeed = 0.65;

  const noiseTex = createPerContextNoiseTexture();
  let disposed = false;
  let inViewport = true;
  let rafId: number | null = null;
  let lastFrameTime = performance.now();
  let controlsDirty = false;
  let nextEntryId = 1;

  // Scene state
  let currentText = '';
  let currentPalette: HyphaColorPalette = HYPHA_PALETTES[0];
  let currentBg = '#C0C899';
  let mutation = 0.25;
  let growthAmp = 10;
  let surfaceScale = 0.5;
  let viewMode: 'surface' | 'filaments' = 'surface';
  let paused = false;
  let noiseScaleVec = randomNoiseScale();
  let targetCamZ = 2800;

  let entries: WordEntry[] = [];
  let manifestLetters: Record<string, ScaffoldLetterMeta> | null = null;
  let nWidth = 210;
  let nHeight = 210;

  let lastStatusEmit = 0;
  let lastStatusGrowing = false;
  let lastStatusCount = -1;
  let statusTimer: ReturnType<typeof setTimeout> | null = null;

  const applyPaletteToUniforms = (u: HyphaUniforms, pal: HyphaColorPalette) => {
    u.color1.value.setRGB(pal[0][0][0] / 255, pal[0][0][1] / 255, pal[0][0][2] / 255);
    u.color2.value.setRGB(pal[1][0][0] / 255, pal[1][0][1] / 255, pal[1][0][2] / 255);
    u.color3.value.setRGB(pal[2][0][0] / 255, pal[2][0][1] / 255, pal[2][0][2] / 255);
    u.color4.value.setRGB(pal[3][0][0] / 255, pal[3][0][1] / 255, pal[3][0][2] / 255);
    u.color5.value.setRGB(pal[4][0][0] / 255, pal[4][0][1] / 255, pal[4][0][2] / 255);
    u.colorStop1.value = pal[0][1];
    u.colorStop2.value = pal[1][1];
    u.colorStop3.value = pal[2][1];
    u.colorStop4.value = pal[3][1];
    u.colorStop5.value = pal[4][1];
  };

  const applySurfaceToEntry = (e: LetterEntry) => {
    e.uniforms.uGrowthScale.value = growthAmp / 10;
    e.uniforms.uSurfaceMix.value = surfaceScale;
  };

  const flushStatus = () => {
    if (statusTimer !== null) {
      clearTimeout(statusTimer);
      statusTimer = null;
    }
    lastStatusEmit = performance.now();
    const letters = entries.filter((e): e is LetterEntry => e.kind === 'letter');
    if (letters.length === 0) {
      lastStatusGrowing = false;
      lastStatusCount = 0;
      callbacks.onStatusChange?.({ growing: false, progress: 0, letterCount: 0 });
      return;
    }
    const growing = letters.some((l) => l.stillGrowing);
    const avg =
      letters.reduce((acc, l) => acc + (l.stillGrowing ? Math.min(1, l.growthRatio / l.meta.threshold) : 1), 0) /
      letters.length;
    lastStatusGrowing = growing;
    lastStatusCount = letters.length;
    callbacks.onStatusChange?.({ growing, progress: avg, letterCount: letters.length });
  };

  const emitStatus = () => {
    const letters = entries.filter((e): e is LetterEntry => e.kind === 'letter');
    const growing = letters.some((l) => l.stillGrowing);
    const count = letters.length;
    const now = performance.now();
    if (growing !== lastStatusGrowing || count !== lastStatusCount || now - lastStatusEmit >= 100) {
      flushStatus();
    } else if (statusTimer === null) {
      statusTimer = setTimeout(flushStatus, Math.max(10, 100 - (now - lastStatusEmit)));
    }
  };

  const resize = () => {
    const rect = container.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    wake();
  };

  const layoutWord = () => {
    // Group into lines separated by spaces if wider than 10 N-widths (exact Fa/Ga style)
    const maxLineW = 10 * nWidth;
    const measureLine = (list: WordEntry[]) => {
      let w = 0;
      for (let i = 0; i < list.length; i += 1) {
        const it = list[i];
        if (it.kind === 'space') {
          if (i > 0 && i < list.length - 1) w += (1.2 / 9) * 5 * nWidth;
        } else {
          w += it.meta.width;
          if (i > 0) w += kernLeft(it.chr) * nWidth;
          if (i < list.length - 1) w += kernRight(it.chr) * nWidth;
        }
      }
      return w;
    };

    const lines: WordEntry[][] = [[]];
    for (const entry of entries) {
      const last = lines[lines.length - 1];
      if (entry.kind === 'space') {
        if (last.length > 0) {
          if (measureLine(last) > maxLineW * 0.65) {
            lines.push([]);
            continue;
          }
          last.push(entry);
        }
      } else {
        last.push(entry);
        if (measureLine(last) > maxLineW && last.length > 1) {
          const popped = last.pop()!;
          lines.push([popped]);
        }
      }
    }

    const activeLines = lines.filter((l) => l.length > 0);
    const lineGap = nHeight * (1.2 / 9) * 2;
    const startZ =
      -(activeLines.length * nHeight + Math.max(0, activeLines.length - 1) * lineGap) * 0.5 +
      nHeight * 0.5;

    for (let li = 0; li < activeLines.length; li += 1) {
      const line = activeLines[li];
      const z = startZ + (nHeight + lineGap) * li;
      const totalW = measureLine(line);
      let cursorX = -totalW * 0.5;
      for (let i = 0; i < line.length; i += 1) {
        const it = line[i];
        if (it.kind === 'space') {
          cursorX += (1.2 / 9) * 5 * nWidth;
        } else {
          if (i > 0) cursorX += kernLeft(it.chr) * nWidth;
          it.targetPos.set(cursorX + it.meta.width * 0.5, 0, z);
          cursorX += it.meta.width;
          if (i < line.length - 1) cursorX += kernRight(it.chr) * nWidth;
        }
      }
    }

    const letterCount = entries.filter((e) => e.kind === 'letter').length;
    const aspectBoost = camera.aspect < 1.5 ? 1.5 / Math.max(0.6, camera.aspect) : 1;
    targetCamZ = (900 + 275 * Math.max(1, letterCount)) * aspectBoost;
    wake();
  };

  const makeLetterMaterial = (u: HyphaUniforms): THREE.MeshPhongMaterial => {
    const mat = new THREE.MeshPhongMaterial({
      color: 0xffffff,
      specular: new THREE.Color(0x222222),
      shininess: 16,
      transparent: false,
      side: THREE.FrontSide,
    });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u);

      shader.vertexShader = shader.vertexShader.replace(
        '#include <displacementmap_pars_vertex>',
        BLOOM_VERTEX_PARS_GLSL,
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <displacementmap_vertex>',
        `
        vec3 hyphaObjNorm = length(objectNormal) > 1e-5 ? normalize(objectNormal) : vec3(0.0, 0.0, 1.0);
        vec3 hyphaDispBase = mix(aDispLo, aDispHi, uSurfaceMix) * uGrowthScale;
        hyphaDisplacement = hyphaDispBase * max(surfaceGrowthAge, 0.33);
        transformed += hyphaDispBase * surfaceGrowthAge;
        vHyphaWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vHyphaNormal = normalize(normalMatrix * hyphaObjNorm);
        `,
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <bumpmap_pars_fragment>',
        FRAG_PARS_GLSL,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `
        vec3 normal = normalize(vHyphaNormal);
        vec3 nonPerturbedNormal = normal;
        `,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
        normal = hyphaPerturbNormal(-vViewPosition, normal, dHdxy_fwd(vHyphaWorldPos));
        `,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <logdepthbuf_fragment>',
        `
        #include <logdepthbuf_fragment>
        float hyphaColorDisp = length(hyphaDisplacement) / 20.0;
        diffuseColor.rgb = hyphaColorGradient(
          hyphaColorDisp, color1, color2, color3, color4, color5,
          colorStop1, colorStop2, colorStop3, colorStop4, colorStop5
        );
        `,
      );
    };
    mat.customProgramCacheKey = () => 'hypha-phong-baked-v4';
    return mat;
  };

  const disposeEntry = (entry: WordEntry) => {
    if (entry.kind !== 'letter') return;
    entry.job?.cancel();
    entry.job = null;
    rootGroup.remove(entry.group);
    entry.mesh.geometry.dispose();
    entry.mesh.material.dispose();
    entry.lines.geometry.dispose();
    entry.lines.material.dispose();
  };

  const createLetterEntry = (chr: string, meta: ScaffoldLetterMeta): LetterEntry => {
    const uniforms: HyphaUniforms = {
      surfaceGrowthAge: { value: 0 },
      uGrowthScale: { value: growthAmp / 10 },
      uSurfaceMix: { value: surfaceScale },
      hyphaBumpScale: { value: 0.2 },
      bumpNoiseScale: { value: new THREE.Vector3(0.75, 0.1, 0.1) },
      noiseTexture: { value: noiseTex },
      color1: { value: new THREE.Color() },
      color2: { value: new THREE.Color() },
      color3: { value: new THREE.Color() },
      color4: { value: new THREE.Color() },
      color5: { value: new THREE.Color() },
      colorStop1: { value: 0 },
      colorStop2: { value: 0.25 },
      colorStop3: { value: 0.5 },
      colorStop4: { value: 0.75 },
      colorStop5: { value: 1 },
    };
    applyPaletteToUniforms(uniforms, currentPalette);

    const meshGeo = new THREE.BufferGeometry();
    const mat = makeLetterMaterial(uniforms);
    const mesh = new THREE.Mesh(meshGeo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false; // stay hidden until first valid geometry arrives from worker

    const lineGeo = new THREE.BufferGeometry();
    const lineColor = currentBg === '#141414' ? 0xf2f2f2 : 0x1b1b1b;
    const lineMat = new THREE.LineBasicMaterial({
      color: lineColor,
      transparent: true,
      opacity: 0.85,
    });
    const lines = new THREE.LineSegments(lineGeo, lineMat);
    lines.frustumCulled = false;
    lines.visible = viewMode === 'filaments';

    const group = new THREE.Group();
    group.add(mesh);
    group.add(lines);
    rootGroup.add(group);

    const entry: LetterEntry = {
      kind: 'letter',
      id: nextEntryId++,
      chr,
      meta,
      group,
      mesh,
      lines,
      uniforms,
      job: null,
      stillGrowing: true,
      bloomProgress: 0,
      targetPos: new THREE.Vector3(0, 0, 0),
      growthRatio: 0,
    };
    applySurfaceToEntry(entry);

    const ctrl = createDefaultHyphaControls(chr, mutation);
    ctrl.displacementNoiseScale = [noiseScaleVec[0], noiseScaleVec[1], noiseScaleVec[2]];
    void spawnHyphaLetterJob(
      chr,
      ctrl,
      viewMode === 'filaments',
      (u) => {
        if (disposed || !entries.includes(entry)) return;
        entry.stillGrowing = u.stillGrowing;
        entry.growthRatio = u.growthRatio;

        if (u.vertices.length > 0 && u.faces.length > 0) {
          const geo = entry.mesh.geometry;
          updateBufferAttr(geo, 'position', u.vertices, 3, u.subdivided);
          updateBufferAttr(geo, 'normal', u.normals, 3, u.subdivided);
          const dispLoAttr = updateBufferAttr(geo, 'aDispLo', u.dispLo, 3, u.subdivided);
          if (u.dispHi.buffer === u.dispLo.buffer) {
            if (geo.getAttribute('aDispHi') !== dispLoAttr) {
              geo.setAttribute('aDispHi', dispLoAttr);
            }
          } else {
            if (geo.getAttribute('aDispHi') === dispLoAttr) {
              geo.deleteAttribute('aDispHi');
            }
            updateBufferAttr(geo, 'aDispHi', u.dispHi, 3, u.subdivided);
          }
          updateIndexAttr(geo, u.faces, u.subdivided);
          geo.setDrawRange(0, u.faces.length);
          entry.mesh.visible = viewMode === 'surface';
        }

        if (u.sections) {
          const lGeo = entry.lines.geometry;
          updateBufferAttr(lGeo, 'position', u.sections, 3, u.subdivided);
          lGeo.setDrawRange(0, (u.sections.length / 3) | 0);
        }

        if (u.subdivided) {
          entry.bloomProgress = 0.001;
        }
        emitStatus();
        wake();
      },
      (sections) => {
        if (disposed || !entries.includes(entry)) return;
        const lGeo = entry.lines.geometry;
        updateBufferAttr(lGeo, 'position', sections, 3, !entry.stillGrowing);
        lGeo.setDrawRange(0, (sections.length / 3) | 0);
        wake();
      },
    ).then((handle) => {
      if (disposed || !entries.includes(entry)) {
        handle.cancel();
        return;
      }
      entry.job = handle;
      if (paused) handle.pause();
    });

    return entry;
  };

  const applyText = (raw: string) => {
    const cleaned = raw
      .toUpperCase()
      .replace(/[^A-Z ]/g, '')
      .replace(/\s+/g, ' ')
      .slice(0, 10);

    currentText = cleaned;
    if (!manifestLetters) return;

    // Diff existing entries to reuse untouched letters (zero wasted regrowth!)
    const prev = entries;
    const next: WordEntry[] = [];
    let p = 0;

    // Longest matching prefix
    while (p < cleaned.length && p < prev.length) {
      const ch = cleaned[p];
      const pe = prev[p];
      if ((ch === ' ' && pe.kind === 'space') || (pe.kind === 'letter' && pe.chr === ch)) {
        next.push(pe);
        p += 1;
      } else {
        break;
      }
    }

    // Dispose diverging tail
    for (let i = p; i < prev.length; i += 1) {
      disposeEntry(prev[i]);
    }

    // Spawn only newly added characters
    for (let i = p; i < cleaned.length; i += 1) {
      const ch = cleaned[i];
      if (ch === ' ') {
        next.push({ kind: 'space', id: nextEntryId++ });
      } else {
        const meta = manifestLetters[ch];
        if (meta) {
          const entry = createLetterEntry(ch, meta);
          next.push(entry);
        }
      }
    }

    entries = next;
    layoutWord();
    // Snap immediately when first letter spawns so initial frame is centered
    for (const e of entries) {
      if (e.kind === 'letter' && e.group.position.lengthSq() === 0) {
        e.group.position.copy(e.targetPos);
      }
    }
    emitStatus();
    wake();
  };

  const regrow = () => {
    noiseScaleVec = randomNoiseScale();
    const saved = currentText;
    for (const e of entries) disposeEntry(e);
    entries = [];
    applyText(saved);
  };

  const renderFrame = (now: number) => {
    rafId = null;
    if (disposed) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    let needsMore = false;

    // Smooth camera distance easing
    const dz = targetCamZ - camera.position.length();
    if (Math.abs(dz) > 0.5) {
      const curLen = camera.position.length() || 1;
      const nextLen = curLen + dz * Math.min(1, dt * 6);
      camera.position.multiplyScalar(nextLen / curLen);
      needsMore = true;
    }

    // Smooth letter position easing & GPU bloom age animation (zero worker roundtrips!)
    for (const e of entries) {
      if (e.kind !== 'letter') continue;
      if (e.group.position.distanceToSquared(e.targetPos) > 0.1) {
        e.group.position.lerp(e.targetPos, Math.min(1, dt * 8));
        needsMore = true;
      }
      if (!e.stillGrowing && e.bloomProgress < 1) {
        e.bloomProgress = Math.min(1, e.bloomProgress + dt * 0.55);
        e.uniforms.surfaceGrowthAge.value = hyphaBloomEase(e.bloomProgress);
        needsMore = true;
      }
    }

    controls.update();
    if (controlsDirty) {
      controlsDirty = false;
      needsMore = true;
    }

    renderer.render(scene, camera);

    // Zero-idle loop: stop rAF automatically when off-screen or settled!
    if (inViewport && needsMore) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  const wake = () => {
    if (disposed || !inViewport || rafId !== null) return;
    lastFrameTime = performance.now();
    rafId = requestAnimationFrame(renderFrame);
  };

  controls.addEventListener('change', () => {
    controlsDirty = true;
    wake();
  });

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);

  const io = new IntersectionObserver(
    (items) => {
      inViewport = items.some((it) => it.isIntersecting);
      if (inViewport) wake();
    },
    { rootMargin: '120px' },
  );
  io.observe(container);

  resize();

  // Load scaffold manifest immediately so letters start growing without waiting for HDR maps
  void getHyphaManifest()
    .then((manifest) => {
      if (disposed) return;
      manifestLetters = manifest.letters;
      if (manifest.letters.N) {
        nWidth = manifest.letters.N.width;
        nHeight = manifest.letters.N.height;
      }
      if (currentText && entries.length === 0) {
        applyText(currentText);
      }
      wake();
    })
    .catch((err: unknown) => {
      if (!disposed) {
        console.error('[Hypha] Failed to load scaffolds manifest:', err);
        const activeLang: Lang =
          lang ??
          (typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'ru');
        callbacks.onError?.(
          activeLang === 'ru'
            ? 'Не удалось загрузить 3D-скаффолды Hypha'
            : 'Failed to load Hypha 3D scaffolds',
        );
      }
    });

  return {
    setText: applyText,
    regrow,
    setPaused: (p) => {
      paused = p;
      for (const e of entries) {
        if (e.kind !== 'letter') continue;
        if (p) e.job?.pause();
        else e.job?.resume();
      }
    },
    setViewMode: (mode) => {
      viewMode = mode;
      for (const e of entries) {
        if (e.kind !== 'letter') continue;
        const hasMesh = Boolean(e.mesh.geometry.attributes.position);
        e.mesh.visible = mode === 'surface' && hasMesh;
        e.lines.visible = mode === 'filaments';
        e.job?.setSections(mode === 'filaments');
      }
      wake();
    },
    setPalette: (palette) => {
      currentPalette = palette;
      for (const e of entries) {
        if (e.kind === 'letter') applyPaletteToUniforms(e.uniforms, palette);
      }
      wake();
    },
    setBackground: (hex) => {
      currentBg = hex;
      renderer.setClearColor(new THREE.Color(hex), 1);
      const lineColor = hex === '#141414' ? 0xf2f2f2 : 0x1b1b1b;
      for (const e of entries) {
        if (e.kind === 'letter') e.lines.material.color.setHex(lineColor);
      }
      wake();
    },
    setMutation: (value) => {
      mutation = value;
      const strength = 1e-6 + 0.009999 * (1 - Math.min(1, value / 0.6));
      for (const e of entries) {
        if (e.kind === 'letter') {
          e.job?.updateControls({
            escapeProbability: value,
            substrateStrength: strength,
          });
        }
      }
    },
    setGrowth: (value) => {
      growthAmp = value;
      for (const e of entries) {
        if (e.kind === 'letter') applySurfaceToEntry(e);
      }
      wake();
    },
    setSurface: (value) => {
      surfaceScale = value;
      for (const e of entries) {
        if (e.kind === 'letter') applySurfaceToEntry(e);
      }
      wake();
    },
    takeScreenshot: () => {
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
    dispose: () => {
      disposed = true;
      if (statusTimer !== null) {
        clearTimeout(statusTimer);
        statusTimer = null;
      }
      if (rafId !== null) cancelAnimationFrame(rafId);
      io.disconnect();
      resizeObserver.disconnect();
      for (const e of entries) disposeEntry(e);
      entries = [];
      noiseTex.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
