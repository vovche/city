// Street reflection probe (ZP-style, 15 m refresh + ping-pong crossfade) and a
// deterministic window room atlas (4 rows × 4 columns of 128 px room interiors).
// Deep Babylon imports only; both stay headless-safe for NullEngine unit tests.
import { Constants } from '@babylonjs/core/Engines/constants';
import type { Material } from '@babylonjs/core/Materials/material';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial';
import { PBRBaseMaterial } from '@babylonjs/core/Materials/PBR/pbrBaseMaterial';
import { PBRBaseSimpleMaterial } from '@babylonjs/core/Materials/PBR/pbrBaseSimpleMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe';
import type { Scene } from '@babylonjs/core/scene';

export const STREET_PROBE_MOVE_M = 15;
export const STREET_PROBE_RADIUS_M = 160;
export const WINDOW_ROOM_ATLAS_SIZE = 512;

const STREET_PROBE_CUBE_SIZE = 128;
// Leave headroom for a busy rendered frame before the 500 ms completion target.
const MAX_CAPTURE_DEFERRAL_MS = 400;
const PROBE_EYE_OFFSET_M = 1.5;
const PROBE_MIN_HEIGHT_M = 3;
const CITY_SKY_NAME = 'city-sky';

// Runtime player/car/avatar/UI meshes are excluded from probe captures by name.
const EXCLUDED_PREFIXES = [
  'player-',
  'bell-ui-',
  'bell-hud-',
  'ghost/',
  'traffic/',
  'hero-car/',
  'dynamic/',
  'ui/',
  'hud/',
];
const EXCLUDED_TOKENS = /(^|[/_\-. ])(player|avatar|car|cars|ui|hud)([/_\-. ]|$)/i;

export interface StreetProbe {
  setSourceMeshes(meshes: readonly AbstractMesh[]): void;
  /** May defer eligible captures until the next quiet frame. */
  update(
    cameraPos: Vector3,
    night: boolean,
    settled?: boolean,
    force?: boolean,
    defer?: boolean,
  ): boolean;
  getTexture(): BaseTexture | null;
  isReady(): boolean;
  setEnabled(on: boolean): void;
  dispose(): void;
}

function isProbeSource(mesh: AbstractMesh): boolean {
  const name = mesh.name ?? '';
  if (EXCLUDED_TOKENS.test(name)) return false;
  return !EXCLUDED_PREFIXES.some(prefix => name.startsWith(prefix));
}

function boundingSphereWithin(
  mesh: AbstractMesh,
  x: number,
  y: number,
  z: number,
  radiusSq: number,
): boolean {
  try {
    mesh.computeWorldMatrix(true);
    const center = mesh.getBoundingInfo()?.boundingSphere?.centerWorld;
    if (!center) return false;
    const dx = center.x - x;
    const dy = center.y - y;
    const dz = center.z - z;
    return dx * dx + dy * dy + dz * dz <= radiusSq;
  } catch {
    return false;
  }
}

function samplesProbe(material: Material, cube: BaseTexture): boolean {
  if (material.hasTexture(cube)) return true;
  if (material instanceof MultiMaterial) {
    return material.subMaterials.some(
      subMaterial => subMaterial && samplesProbe(subMaterial, cube),
    );
  }
  if (!(material instanceof PBRBaseMaterial)) return false;
  const explicit =
    material instanceof PBRMaterial
      ? material.reflectionTexture
      : material instanceof PBRBaseSimpleMaterial
        ? material.environmentTexture
        : null;
  return (
    !explicit || (material.subSurface.isRefractionEnabled && !material.subSurface.refractionTexture)
  );
}

export function createStreetProbe(scene: Scene): StreetProbe {
  let enabled = true;
  let ready = false;
  let disposed = false;
  let lastNight = false;
  let forcePending = false;
  let eligibleSince: number | undefined;
  const lastPos = new Vector3();
  let sourceMeshes = new Set<AbstractMesh>();
  let captureAwaitingBind = false;
  let current: ReflectionProbe | null = null;

  function ensureProbe(): ReflectionProbe | null {
    if (current) return current;
    try {
      const probe = new ReflectionProbe('street-probe', STREET_PROBE_CUBE_SIZE, scene, true);
      probe.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
      // Render-once can retry an unready render list. Check again before any pass,
      // in case a material started sampling this cube since the capture request.
      probe.cubeTexture.onBeforeBindObservable.add(() => {
        captureAwaitingBind = false;
        pruneRenderList(
          probe,
          mesh => !samplesProbe(mesh.material ?? scene.defaultMaterial, probe.cubeTexture),
        );
      });
      current = probe;
      return probe;
    } catch {
      // NullEngine or disposed scene: skip the capture cleanly.
      return null;
    }
  }

  function pruneRenderList(probe: ReflectionProbe, keep: (mesh: AbstractMesh) => boolean): boolean {
    const list = probe.renderList;
    if (!list?.some(mesh => mesh.isDisposed() || !keep(mesh))) return false;
    probe.renderList = list.filter(mesh => !mesh.isDisposed() && keep(mesh));
    return true;
  }

  function contributes(mesh: AbstractMesh, position: Vector3, cube: BaseTexture): boolean {
    if (mesh.isDisposed() || !mesh.isEnabled()) return false;
    if (mesh.name !== CITY_SKY_NAME) {
      if (!mesh.isVisible) return false;
      if (
        !boundingSphereWithin(mesh, position.x, position.y, position.z, STREET_PROBE_RADIUS_M ** 2)
      ) {
        return false;
      }
    }
    return !samplesProbe(mesh.material ?? scene.defaultMaterial, cube);
  }

  function isTextureReady(): boolean {
    return !disposed && enabled && ready && current !== null;
  }

  function update(
    cameraPos: Vector3,
    night: boolean,
    settled = true,
    force = false,
    defer = false,
  ): boolean {
    if (!enabled || disposed) return false;
    forcePending ||= force;
    if (current) pruneRenderList(current, () => true);
    if (settled === false) {
      eligibleSince = undefined;
      return false;
    }
    const shouldCapture =
      forcePending ||
      !ready ||
      night !== lastNight ||
      Vector3.DistanceSquared(cameraPos, lastPos) >= STREET_PROBE_MOVE_M * STREET_PROBE_MOVE_M;
    if (!shouldCapture) {
      eligibleSince = undefined;
      return false;
    }
    if (defer) {
      const now = performance.now();
      eligibleSince ??= now;
      if (now - eligibleSince < MAX_CAPTURE_DEFERRAL_MS) return false;
    }
    const probe = ensureProbe();
    if (!probe) return false;
    const position = new Vector3(
      cameraPos.x,
      Math.max(cameraPos.y + PROBE_EYE_OFFSET_M, PROBE_MIN_HEIGHT_M),
      cameraPos.z,
    );
    try {
      probe.position.copyFrom(position);
      probe.renderList = Array.from(sourceMeshes).filter(mesh =>
        contributes(mesh, position, probe.cubeTexture),
      );
      probe.cubeTexture.resetRefreshCounter();
      captureAwaitingBind = true;
    } catch {
      return false;
    }
    ready = true;
    eligibleSince = undefined;
    forcePending = false;
    lastPos.copyFrom(cameraPos);
    lastNight = night;
    return true;
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    enabled = false;
    ready = false;
    sourceMeshes.clear();
    sceneDisposeObserver.remove();
    const probe = current;
    current = null;
    try {
      probe?.dispose();
    } catch {
      // Scene already disposed.
    }
  }

  const sceneDisposeObserver = scene.onDisposeObservable.addOnce(() => dispose());

  return {
    setSourceMeshes(meshes: readonly AbstractMesh[]): void {
      if (disposed) return;
      const next = new Set<AbstractMesh>();
      const probe = ready ? current : null;
      for (const mesh of meshes) {
        if (!mesh || mesh.isDisposed() || next.has(mesh) || !isProbeSource(mesh)) continue;
        next.add(mesh);
        if (probe && !forcePending && !sourceMeshes.has(mesh)) {
          forcePending = contributes(mesh, probe.position, probe.cubeTexture);
        }
      }
      if (probe) {
        const retired = pruneRenderList(probe, mesh => next.has(mesh));
        // A queued pass will already pick up the pruned list.
        forcePending ||= retired && !captureAwaitingBind;
      }
      if (enabled) sourceMeshes = next;
    },
    update,
    getTexture(): BaseTexture | null {
      if (!isTextureReady()) return null;
      try {
        return current!.cubeTexture;
      } catch {
        return null;
      }
    },
    isReady(): boolean {
      return isTextureReady();
    },
    setEnabled(on: boolean): void {
      if (disposed || enabled === on) return;
      enabled = on;
      eligibleSince = undefined;
      forcePending = false;
      captureAwaitingBind = false;
      if (!on) {
        sourceMeshes.clear();
        if (current) current.renderList = [];
      }
      ready = false;
    },
    dispose,
  };
}

// ---------------------------------------------------------------------------
// Window room atlas: pure RGBA8 top-down 4×4 tile atlas (rows = room styles,
// columns = colour/wall variations), deterministic across Bun and browsers.
// ---------------------------------------------------------------------------

type Rgb = [number, number, number];
type RgbTuple = readonly [number, number, number];

const patch = (target: Rgb, color: RgbTuple, alpha: number): void => {
  if (alpha <= 0) return;
  target[0] += (color[0] - target[0]) * alpha;
  target[1] += (color[1] - target[1]) * alpha;
  target[2] += (color[2] - target[2]) * alpha;
};

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const rect = (
  u: number,
  v: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  soft = 0.006,
): number =>
  smooth(x0 - soft, x0 + soft, u) *
  (1 - smooth(x1 - soft, x1 + soft, u)) *
  smooth(y0 - soft, y0 + soft, v) *
  (1 - smooth(y1 - soft, y1 + soft, v));

function hash2(ix: number, iy: number, seed: number): number {
  let h =
    Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

const BOOK_COLORS: readonly RgbTuple[] = [
  [150, 72, 62],
  [92, 118, 138],
  [104, 132, 86],
  [190, 156, 84],
  [120, 92, 136],
  [172, 116, 74],
];

const LIVING_WALLS: readonly RgbTuple[] = [
  [226, 210, 184],
  [221, 200, 170],
  [234, 218, 198],
  [212, 194, 168],
];
const SOFA_X: readonly (readonly [number, number])[] = [
  [0.12, 0.58],
  [0.4, 0.88],
  [0.14, 0.6],
  [0.36, 0.84],
];
const ART_X: readonly (readonly [number, number])[] = [
  [0.36, 0.64],
  [0.32, 0.58],
  [0.38, 0.66],
  [0.34, 0.62],
];
const ART_COLORS: readonly RgbTuple[] = [
  [116, 148, 142],
  [178, 116, 88],
  [198, 164, 92],
  [128, 132, 162],
];

function paintLiving(u: number, v: number, col: number, px: Rgb): void {
  const wall = LIVING_WALLS[col]!;
  const plaster = (noise(u * 7, v * 6, 101 + col) - 0.5) * 10;
  px[0] = wall[0] + plaster + (1 - v) * 7;
  px[1] = wall[1] + plaster + (1 - v) * 6;
  px[2] = wall[2] + plaster + (1 - v) * 4;

  const ceil = 1 - smooth(0.115, 0.135, v);
  patch(px, [242, 236, 224], ceil * 0.9);
  patch(px, [208, 196, 174], rect(u, v, 0, 0.742, 1, 0.79) * 0.9);

  const floor = smooth(0.774, 0.792, v);
  if (floor > 0) {
    const plank = Math.floor((u + (Math.floor(v * 7) % 2) * 0.5) * 5);
    const shade = (hash2(plank, col, 411) - 0.5) * 20;
    const grain = (noise(u * 10, v * 34, 300 + col) - 0.5) * 14;
    const gx = (u * 5 + (Math.floor(v * 7) % 2) * 0.5) % 1;
    const seam =
      (1 - smooth(0, 0.045, Math.min(gx, 1 - gx))) * 0.38 +
      (1 - smooth(0, 0.04, Math.min((v * 7) % 1, 1 - ((v * 7) % 1)))) * 0.22;
    px[0] += (148 + shade + grain - seam * 55 - px[0]) * floor;
    px[1] += (108 + shade * 0.7 + grain * 0.7 - seam * 42 - px[1]) * floor;
    px[2] += (74 + shade * 0.5 + grain * 0.5 - seam * 30 - px[2]) * floor;
  }

  const sofa = SOFA_X[col]!;
  const sx0 = sofa[0];
  const sx1 = sofa[1];
  patch(px, [44, 34, 26], rect(u, v, sx0 - 0.02, 0.745, sx1 + 0.02, 0.805, 0.016) * 0.38);
  patch(px, [122, 94, 76], rect(u, v, sx0, 0.53, sx1, 0.73));
  patch(px, [102, 78, 62], rect(u, v, sx0 - 0.02, 0.635, sx1 + 0.02, 0.788));
  const arms = Math.max(
    rect(u, v, sx0 - 0.045, 0.58, sx0 + 0.02, 0.788),
    rect(u, v, sx1 - 0.02, 0.58, sx1 + 0.045, 0.788),
  );
  patch(px, [134, 104, 82], arms);
  patch(
    px,
    [80, 60, 46],
    rect(u, v, (sx0 + sx1) / 2 - 0.008, 0.635, (sx0 + sx1) / 2 + 0.008, 0.788) * 0.85,
  );
  patch(px, [154, 124, 100], rect(u, v, sx0 + 0.02, 0.535, sx1 - 0.02, 0.558, 0.004) * 0.7);

  const shelfLeft = col % 2 === 0;
  const bx0 = shelfLeft ? 0.06 : 0.76;
  const bx1 = shelfLeft ? 0.24 : 0.94;
  const shelf = rect(u, v, bx0, 0.26, bx1, 0.782);
  if (shelf > 0) {
    patch(px, [98, 72, 52], shelf);
    const inner = rect(u, v, bx0 + 0.014, 0.274, bx1 - 0.014, 0.768, 0.004);
    patch(px, [70, 52, 38], inner);
    for (const sy of [0.41, 0.54, 0.665]) {
      patch(px, [122, 92, 64], rect(u, v, bx0 + 0.008, sy - 0.008, bx1 - 0.008, sy + 0.008, 0.003));
    }
    if (u > bx0 + 0.018 && u < bx1 - 0.018 && v > 0.28 && v < 0.762) {
      const rowIndex = v < 0.41 ? 0 : v < 0.54 ? 1 : v < 0.665 ? 2 : 3;
      const bookPos = (u - bx0) * 19 + rowIndex * 3.7;
      const bi = Math.floor(bookPos);
      if (bookPos - bi < 0.78) {
        const book =
          BOOK_COLORS[
            Math.floor(hash2(bi, rowIndex, 777 + col) * BOOK_COLORS.length) % BOOK_COLORS.length
          ]!;
        patch(px, book, 0.92);
      }
    }
  }

  const art = ART_X[col]!;
  const ax0 = art[0];
  const ax1 = art[1];
  const frame = rect(u, v, ax0, 0.255, ax1, 0.435, 0.004);
  if (frame > 0) {
    patch(px, [90, 68, 48], frame);
    const inside = rect(u, v, ax0 + 0.015, 0.27, ax1 - 0.015, 0.42, 0.003);
    if (inside > 0) {
      const artCol = ART_COLORS[col]!;
      const horizon = smooth(0.345, 0.375, v);
      const sun = Math.exp(
        -(((u - (ax0 + ax1) / 2 + 0.03) / 0.04) ** 2 + ((v - 0.315) / 0.03) ** 2),
      );
      patch(px, [artCol[0] * 0.72, artCol[1] * 0.78, artCol[2] * 0.86], inside);
      patch(px, [artCol[0] * 1.08, artCol[1] * 0.96, artCol[2] * 0.82], horizon * inside);
      patch(px, [238, 214, 150], sun * inside * 0.8);
    }
  }

  const glow = Math.exp(-((u - 0.5) ** 2 * 7 + (v - 0.02) ** 2 * 35)) * 0.24;
  patch(px, [255, 244, 220], glow);
}

const KITCHEN_WALLS: readonly RgbTuple[] = [
  [204, 222, 208],
  [212, 226, 216],
  [222, 222, 204],
  [198, 219, 211],
];
const KITCHEN_CABINETS: readonly RgbTuple[] = [
  [152, 176, 164],
  [164, 184, 176],
  [184, 186, 168],
  [144, 170, 164],
];
const KITCHEN_UPPERS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [0.05, 0.44],
    [0.56, 0.95],
  ],
  [
    [0.06, 0.38],
    [0.62, 0.95],
  ],
  [
    [0.05, 0.48],
    [0.58, 0.95],
  ],
  [[0.46, 0.95]],
];

function paintKitchen(u: number, v: number, col: number, px: Rgb): void {
  const wall = KITCHEN_WALLS[col]!;
  px[0] = wall[0];
  px[1] = wall[1];
  px[2] = wall[2];
  patch(px, [238, 240, 234], (1 - smooth(0.095, 0.115, v)) * 0.9);

  if (v > 0.1 && v < 0.505) {
    const gx = u * 8;
    const gy = v * 8;
    const fx = gx - Math.floor(gx);
    const fy = gy - Math.floor(gy);
    const parity = (Math.floor(gx) + Math.floor(gy)) % 2;
    const gloss = (fx + (1 - fy)) * 4 + (parity ? 5 : -4);
    px[0] += gloss;
    px[1] += gloss;
    px[2] += gloss * 0.9;
    const grout = Math.max(
      1 - smooth(0.03, 0.075, Math.min(fx, 1 - fx)),
      1 - smooth(0.03, 0.075, Math.min(fy, 1 - fy)),
    );
    patch(px, [150, 174, 164], grout * 0.55);
  }

  patch(px, [94, 102, 100], rect(u, v, 0, 0.492, 1, 0.537, 0.004) * 0.97);
  patch(px, [166, 174, 170], rect(u, v, 0, 0.494, 1, 0.508, 0.003) * 0.7);
  patch(px, [70, 78, 76], rect(u, v, 0, 0.532, 1, 0.545, 0.003) * 0.65);

  const cabinet = KITCHEN_CABINETS[col]!;
  const lower = rect(u, v, 0, 0.545, 1, 0.782, 0.003);
  if (lower > 0) {
    const grain = (noise(u * 12, v * 9, 620 + col) - 0.5) * 9;
    patch(px, [cabinet[0] + grain, cabinet[1] + grain, cabinet[2] + grain], lower);
    const du = (u * 3) % 1;
    const seam = Math.max(1 - smooth(0, 0.028, du), 1 - smooth(0, 0.028, 1 - du));
    patch(px, [76, 94, 86], seam * lower * 0.75);
    const handle = rect(
      u,
      v,
      (Math.floor(u * 3) + 0.18) / 3,
      0.61,
      (Math.floor(u * 3) + 0.24) / 3,
      0.66,
      0.004,
    );
    patch(px, [62, 70, 68], handle * 0.85);
    patch(px, [78, 82, 78], rect(u, v, 0, 0.748, 1, 0.788, 0.004) * 0.8);
  }
  const floor = smooth(0.776, 0.794, v);
  if (floor > 0) {
    const fx = u * 5;
    const fy = v * 5;
    const tileFx = fx - Math.floor(fx);
    const tileFy = fy - Math.floor(fy);
    const checker = (Math.floor(fx) + Math.floor(fy)) % 2 ? 8 : -6;
    const grout = Math.max(
      1 - smooth(0.02, 0.06, Math.min(tileFx, 1 - tileFx)),
      1 - smooth(0.02, 0.06, Math.min(tileFy, 1 - tileFy)),
    );
    const val = 126 + checker + (noise(u * 16, v * 16, 641) - 0.5) * 8 - grout * 27;
    px[0] += (val - px[0]) * floor;
    px[1] += (val + 2 - px[1]) * floor;
    px[2] += (val - 4 - px[2]) * floor;
  }

  for (const range of KITCHEN_UPPERS[col]!) {
    const [x0, x1] = range;
    const glow = rect(u, v, x0 - 0.01, 0.35, x1 + 0.01, 0.492, 0.02) * Math.exp(-(v - 0.35) * 8);
    patch(px, [255, 198, 112], glow * 0.42);
    const upper = rect(u, v, x0, 0.145, x1, 0.352, 0.004);
    if (upper > 0) {
      patch(px, [186, 205, 193], upper);
      patch(px, [158, 180, 168], rect(u, v, x0, 0.145, x1, 0.162, 0.003) * 0.8);
      const mid = (x0 + x1) / 2;
      patch(px, [92, 112, 102], rect(u, v, mid - 0.006, 0.16, mid + 0.006, 0.348, 0.003) * 0.7);
      patch(px, [62, 70, 68], rect(u, v, mid - 0.06, 0.29, mid - 0.035, 0.31, 0.004) * 0.8);
      patch(px, [62, 70, 68], rect(u, v, mid + 0.035, 0.29, mid + 0.06, 0.31, 0.004) * 0.8);
    }
    patch(px, [255, 218, 146], rect(u, v, x0 + 0.012, 0.354, x1 - 0.012, 0.384, 0.012) * 0.62);
  }
  patch(px, [255, 216, 150], Math.exp(-((u - 0.5) ** 2 * 5 + (v - 0.39) ** 2 * 24)) * 0.16);
}

const BEDROOM_WALLS: readonly RgbTuple[] = [
  [158, 180, 154],
  [198, 152, 130],
  [158, 174, 186],
  [204, 180, 162],
];
const BEDROOM_BLANKETS: readonly RgbTuple[] = [
  [112, 136, 112],
  [166, 106, 86],
  [106, 124, 142],
  [176, 144, 108],
];

function paintBedroom(u: number, v: number, col: number, px: Rgb): void {
  const wall = BEDROOM_WALLS[col]!;
  const weave = (noise(u * 9, v * 7, 720 + col) - 0.5) * 8;
  const stripe = Math.sin(u * Math.PI * 2 * 10) * 3;
  px[0] = wall[0] + weave + stripe + (1 - v) * 5;
  px[1] = wall[1] + weave + stripe + (1 - v) * 5;
  px[2] = wall[2] + weave + stripe + (1 - v) * 4;
  patch(px, [214, 206, 196], (1 - smooth(0.1, 0.12, v)) * 0.85);
  patch(px, [188, 174, 156], rect(u, v, 0, 0.115, 1, 0.145, 0.004) * 0.8);

  const floor = smooth(0.744, 0.762, v);
  if (floor > 0) {
    const plank = Math.floor((u + (Math.floor(v * 6) % 2) * 0.5) * 4);
    const shade = (hash2(plank, col, 812) - 0.5) * 14;
    const grain = (noise(u * 9, v * 30, 801 + col) - 0.5) * 10;
    const seam = (1 - smooth(0, 0.04, Math.min((v * 6) % 1, 1 - ((v * 6) % 1)))) * 22;
    px[0] += (90 + shade + grain - seam - px[0]) * floor;
    px[1] += (68 + shade * 0.75 + grain * 0.7 - seam * 0.8 - px[1]) * floor;
    px[2] += (54 + shade * 0.55 + grain * 0.5 - seam * 0.65 - px[2]) * floor;
  }
  patch(px, [184, 172, 154], rect(u, v, 0, 0.716, 1, 0.756, 0.004) * 0.82);

  const hx0 = 0.25 + (col % 2) * 0.025;
  const hx1 = 0.75 - (Math.floor(col / 2) % 2) * 0.02;
  patch(px, [132, 100, 76], rect(u, v, hx0, 0.3, hx1, 0.63));
  patch(px, [108, 80, 60], rect(u, v, hx0 + 0.02, 0.32, hx1 - 0.02, 0.615, 0.004));
  patch(
    px,
    [96, 70, 52],
    rect(u, v, (hx0 + hx1) / 2 - 0.006, 0.33, (hx0 + hx1) / 2 + 0.006, 0.61, 0.003),
  );
  patch(px, [122, 92, 68], rect(u, v, hx0 + 0.02, 0.32, hx1 - 0.02, 0.35, 0.004) * 0.7);

  for (const nx0 of [0.095, 0.775]) {
    patch(px, [92, 68, 52], rect(u, v, nx0, 0.555, nx0 + 0.13, 0.754, 0.004));
    patch(px, [118, 90, 68], rect(u, v, nx0, 0.555, nx0 + 0.13, 0.573, 0.003) * 0.85);
    const lx = nx0 + 0.065;
    patch(px, [78, 58, 44], rect(u, v, lx - 0.012, 0.47, lx + 0.012, 0.56, 0.003));
    patch(px, [236, 208, 158], rect(u, v, lx - 0.05, 0.37, lx + 0.05, 0.475, 0.006));
    patch(px, [252, 228, 178], rect(u, v, lx - 0.035, 0.385, lx + 0.035, 0.46, 0.006) * 0.7);
    const glow = Math.exp(-((u - lx) ** 2 * 90 + (v - 0.44) ** 2 * 42)) * 0.38;
    patch(px, [255, 206, 132], glow);
  }

  const pillow = Math.max(
    rect(u, v, hx0 + 0.09, 0.505, (hx0 + hx1) / 2 - 0.02, 0.605, 0.008),
    rect(u, v, (hx0 + hx1) / 2 + 0.02, 0.505, hx1 - 0.09, 0.605, 0.008),
  );
  patch(px, [48, 36, 28], rect(u, v, hx0 + 0.08, 0.596, hx1 - 0.08, 0.618, 0.008) * 0.35);
  patch(px, [226, 214, 196], pillow);
  patch(px, [204, 190, 170], rect(u, v, hx0 + 0.1, 0.585, hx1 - 0.1, 0.602, 0.006) * pillow * 0.5);

  const blanket = BEDROOM_BLANKETS[col]!;
  patch(px, [48, 36, 28], rect(u, v, hx0 - 0.01, 0.74, hx1 + 0.01, 0.79, 0.012) * 0.35);
  patch(px, blanket, rect(u, v, hx0 - 0.015, 0.598, hx1 + 0.015, 0.79, 0.008));
  patch(
    px,
    [blanket[0] + 22, blanket[1] + 22, blanket[2] + 22],
    rect(u, v, hx0 - 0.01, 0.6, hx1 + 0.01, 0.635, 0.006) * 0.65,
  );
  patch(
    px,
    [blanket[0] * 0.72, blanket[1] * 0.72, blanket[2] * 0.72],
    rect(u, v, hx0 - 0.005, 0.735, hx1 + 0.005, 0.79, 0.008) * 0.7,
  );
}

const STUDY_WALLS: readonly RgbTuple[] = [
  [168, 156, 120],
  [186, 158, 112],
  [156, 122, 118],
  [138, 152, 164],
];

function paintStudy(u: number, v: number, col: number, px: Rgb): void {
  const wall = STUDY_WALLS[col]!;
  const stripe = Math.sin(u * Math.PI * 2 * 8) * 6;
  const grain = (noise(u * 10, v * 8, 920 + col) - 0.5) * 7;
  px[0] = wall[0] + stripe + grain;
  px[1] = wall[1] + stripe + grain;
  px[2] = wall[2] + stripe + grain * 0.8;
  const dotU = (((u * 8) % 1) - 0.5) * 2;
  const dotV = (((v * 8 + Math.floor(u * 8) * 0.5) % 1) - 0.5) * 2;
  const damask = dotU * dotU + dotV * dotV < 0.09 ? 0.16 : 0;
  patch(px, [255, 246, 222], damask);

  patch(px, [224, 216, 198], (1 - smooth(0.09, 0.108, v)) * 0.9);
  patch(px, [214, 204, 182], rect(u, v, 0, 0.1, 1, 0.158, 0.004));
  patch(px, [132, 118, 96], rect(u, v, 0, 0.122, 1, 0.132, 0.003) * 0.55);
  if (v > 0.11 && v < 0.145 && Math.floor(u * 28) % 2 === 0) {
    patch(px, [176, 164, 140], 0.4);
  }
  patch(px, [92, 80, 64], rect(u, v, 0, 0.155, 1, 0.172, 0.004) * 0.35);

  const floor = smooth(0.774, 0.792, v);
  if (floor > 0) {
    const plank = Math.floor((u + (Math.floor(v * 8) % 2) * 0.5) * 5);
    const shade = (hash2(plank, col, 931) - 0.5) * 16;
    const wood = (noise(u * 11, v * 32, 901 + col) - 0.5) * 12;
    const seam = (1 - smooth(0, 0.04, Math.min((v * 8) % 1, 1 - ((v * 8) % 1)))) * 20;
    px[0] += (116 + shade + wood - seam - px[0]) * floor;
    px[1] += (84 + shade * 0.75 + wood * 0.75 - seam * 0.8 - px[1]) * floor;
    px[2] += (56 + shade * 0.55 + wood * 0.55 - seam * 0.6 - px[2]) * floor;
  }
  patch(px, [176, 158, 128], rect(u, v, 0, 0.75, 1, 0.79, 0.005) * 0.85);

  const shelfOnRight = col % 2 === 0;
  const wx0 = shelfOnRight ? 0.6 : 0.1;
  const wx1 = wx0 + 0.3;
  const shelf = rect(u, v, wx0, 0.21, wx1, 0.786, 0.005);
  if (shelf > 0) {
    patch(px, [116, 84, 56], shelf);
    const inner = rect(u, v, wx0 + 0.016, 0.226, wx1 - 0.016, 0.77, 0.004);
    patch(px, [70, 52, 38], inner);
    for (const sy of [0.355, 0.49, 0.625]) {
      patch(px, [136, 102, 70], rect(u, v, wx0 + 0.01, sy - 0.009, wx1 - 0.01, sy + 0.009, 0.003));
    }
    if (u > wx0 + 0.022 && u < wx1 - 0.022 && v > 0.23 && v < 0.765) {
      const rowIndex = v < 0.355 ? 0 : v < 0.49 ? 1 : v < 0.625 ? 2 : 3;
      const bookPos = (u - wx0) * 17 + rowIndex * 2.3;
      const bi = Math.floor(bookPos);
      if (bookPos - bi < 0.8) {
        const book =
          BOOK_COLORS[
            Math.floor(hash2(bi, rowIndex, 977 + col) * BOOK_COLORS.length) % BOOK_COLORS.length
          ]!;
        patch(px, book, 0.88);
      }
    }
    const mid = (wx0 + wx1) / 2;
    patch(px, [138, 104, 70], rect(u, v, mid - 0.007, 0.212, mid + 0.007, 0.785, 0.003));
    patch(px, [150, 116, 80], rect(u, v, wx0, 0.21, wx1, 0.232, 0.004) * 0.8);
  }

  const dx0 = shelfOnRight ? 0.06 : 0.68;
  const dx1 = dx0 + 0.26;
  patch(px, [148, 114, 78], rect(u, v, dx0 - 0.028, 0.155, dx1 + 0.028, 0.84, 0.005));
  const opening = rect(u, v, dx0, 0.18, dx1, 0.836, 0.004);
  if (opening > 0) {
    const sky = smooth(0.4, 0.09, v) * 0.45;
    const warm = Math.exp(-(((u - (dx0 + dx1) / 2) / 0.09) ** 2 + ((v - 0.48) / 0.28) ** 2)) * 0.3;
    patch(px, [40, 34, 30], opening);
    patch(px, [78, 68, 58], (sky + warm) * opening);
    patch(px, [64, 50, 38], rect(u, v, dx0, 0.8, dx1, 0.836, 0.004) * opening * 0.6);
  }

  const ex = (u - 0.5) / 0.07;
  const ey = (v - 0.3) / 0.1;
  const d = ex * ex + ey * ey;
  const mirror = 1 - smooth(1.0, 1.12, d);
  const mirrorFrame = 1 - smooth(1.28, 1.42, d);
  if (mirrorFrame > 0) {
    patch(px, [132, 98, 64], mirrorFrame);
    const sheen = (u - 0.46) * 1.6;
    patch(px, [104 + sheen * 60, 124 + sheen * 70, 140 + sheen * 80], mirror);
    patch(px, [188, 198, 204], Math.max(0, (u - v * 0.5 - 0.44) * 5) * mirror * 0.35);
  }

  const lampGlow = Math.exp(-((u - 0.5) ** 2 * 30 + (v - 0.24) ** 2 * 55)) * 0.12;
  patch(px, [255, 226, 170], lampGlow);
}

function paintRoom(row: number, col: number, u: number, v: number, px: Rgb): void {
  if (row === 0) paintLiving(u, v, col, px);
  else if (row === 1) paintKitchen(u, v, col, px);
  else if (row === 2) paintBedroom(u, v, col, px);
  else paintStudy(u, v, col, px);

  const side = 1 - smooth(0, 0.11, Math.min(u, 1 - u));
  const bottom = 1 - smooth(0, 0.09, 1 - v);
  const top = 1 - smooth(0, 0.06, v);
  const ao = 1 - 0.26 * side - 0.09 * bottom - 0.05 * top;
  px[0] *= ao;
  px[1] *= ao;
  px[2] *= ao;
}

/** RGBA8 pixels of the 4×4 room atlas; pure, deterministic, no DOM. */
export function buildWindowRoomAtlasPixels(size = WINDOW_ROOM_ATLAS_SIZE): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const tile = size / 4;
  const px: Rgb = [0, 0, 0];
  for (let py = 0; py < size; py++) {
    const fy = (py + 0.5) / tile;
    const row = Math.min(3, Math.floor(fy));
    const v = fy - row;
    for (let pxIndex = 0; pxIndex < size; pxIndex++) {
      const fx = (pxIndex + 0.5) / tile;
      const col = Math.min(3, Math.floor(fx));
      const u = fx - col;
      paintRoom(row, col, u, v, px);
      const i = (py * size + pxIndex) * 4;
      out[i] = px[0] <= 0 ? 0 : px[0] >= 255 ? 255 : Math.round(px[0]);
      out[i + 1] = px[1] <= 0 ? 0 : px[1] >= 255 ? 255 : Math.round(px[1]);
      out[i + 2] = px[2] <= 0 ? 0 : px[2] >= 255 ? 255 : Math.round(px[2]);
      out[i + 3] = 255;
    }
  }
  return out;
}

const atlases = new WeakMap<Scene, RawTexture>();

/** Shared window-interior atlas texture for a scene (disposed with the scene). */
export function getWindowRoomAtlas(scene: Scene): RawTexture {
  const known = atlases.get(scene);
  if (known) return known;
  const size = WINDOW_ROOM_ATLAS_SIZE;
  const texture = new RawTexture(
    buildWindowRoomAtlasPixels(size),
    size,
    size,
    Constants.TEXTUREFORMAT_RGBA,
    scene,
    true,
    false,
    Constants.TEXTURE_TRILINEAR_SAMPLINGMODE,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
  );
  texture.name = 'window-room-atlas';
  texture.wrapU = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  texture.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  texture.anisotropicFilteringLevel = 4;
  texture.onDisposeObservable.addOnce(() => {
    if (atlases.get(scene) === texture) atlases.delete(scene);
  });
  atlases.set(scene, texture);
  return texture;
}
