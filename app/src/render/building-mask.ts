// Temporary per-building visibility in the city editor (L2): the baked city tiles are merged by
// material, so one building cannot be hidden by a mesh mask. Instead a material plugin discards
// building-material fragments inside any hidden footprint (+0.3 m). Up to 64 footprints are packed
// into two vec4 per quad in a UBO, live uniforms: nothing recompiles and the session is untouched.
import { fragmentUniforms } from './fragment-uniforms';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { classifyMaterial } from './layer-families';

export const BUILDING_MASK_PLUGIN_NAME = 'BellBuildingMask';
export const BUILDING_MASK_DEFINE = 'BELL_BUILDING_MASK';
export const BUILDING_MASK_MAX = 64;
export const BUILDING_MASK_MARGIN_M = 0.3;

type Pt2 = readonly [number, number];
export type MaskFootprint = readonly [Pt2, Pt2, Pt2, Pt2];

interface MaskState {
  count: number;
  quads: Float32Array;
}

const stateByScene = new WeakMap<Scene, MaskState>();
const EMPTY_MASK = new Float32Array(BUILDING_MASK_MAX * 8);

function signedArea(quad: MaskFootprint): number {
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i]!;
    const b = quad[(i + 1) % 4]!;
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area;
}

/**
 * Expands a convex footprint by `margin` metres along every edge (mitred corners), so fragments
 * up to the margin outside the outline are hidden as well. A neighbour built wall-to-wall can
 * lose a strip of at most the margin; that is visual only.
 */
export function expandFootprint(quad: MaskFootprint, margin: number): MaskFootprint {
  const area = signedArea(quad);
  const sign = area >= 0 ? 1 : -1;
  const dirs: Pt2[] = [];
  const offsets: Pt2[] = [];
  for (let i = 0; i < 4; i++) {
    const a = quad[i]!;
    const b = quad[(i + 1) % 4]!;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    // Outward normal: right of the walking direction for positive-wound polygons in (x, z).
    const nx = (sign * dz) / len;
    const nz = (-sign * dx) / len;
    dirs.push([dx, dz]);
    offsets.push([a[0] + nx * margin, a[1] + nz * margin]);
  }
  const corners: Pt2[] = [];
  for (let i = 0; i < 4; i++) {
    const prev = (i + 3) % 4;
    const p = offsets[prev]!;
    const r = dirs[prev]!;
    const q = offsets[i]!;
    const s = dirs[i]!;
    const cross = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(cross) < 1e-9) {
      corners.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
      continue;
    }
    const t = ((q[0] - p[0]) * s[1] - (q[1] - p[1]) * s[0]) / cross;
    corners.push([p[0] + r[0] * t, p[1] + r[1] * t]);
  }
  return corners as unknown as MaskFootprint;
}

export function setHiddenBuildingMask(scene: Scene, footprints: readonly MaskFootprint[]): void {
  const quads = new Float32Array(BUILDING_MASK_MAX * 8);
  const count = Math.min(footprints.length, BUILDING_MASK_MAX);
  for (let i = 0; i < count; i++) {
    const q = expandFootprint(footprints[i]!, BUILDING_MASK_MARGIN_M);
    const base = i * 8;
    quads[base] = q[0][0];
    quads[base + 1] = q[0][1];
    quads[base + 2] = q[1][0];
    quads[base + 3] = q[1][1];
    quads[base + 4] = q[2][0];
    quads[base + 5] = q[2][1];
    quads[base + 6] = q[3][0];
    quads[base + 7] = q[3][1];
  }
  stateByScene.set(scene, { count, quads });
}

/** Packed quads and count currently applied to the scene (tests/debug). */
export function hiddenBuildingMask(scene: Scene): { count: number; quads: Float32Array } {
  return stateByScene.get(scene) ?? { count: 0, quads: EMPTY_MASK };
}

function bindMaskUniforms(ubo: UniformBuffer, scene: Scene): void {
  const state = stateByScene.get(scene);
  ubo.updateFloat4('bellMaskMeta', state?.count ?? 0, 0, 0, 0);
  if (state && state.count > 0) ubo.updateFloatArray('bellMaskQuads', state.quads);
}

export class BuildingMaskPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, BUILDING_MASK_PLUGIN_NAME, 222, { [BUILDING_MASK_DEFINE]: false });
    this.registerForExtraEvents = true;
    this._enable(true);
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines[BUILDING_MASK_DEFINE] = classifyMaterial(this._material.name ?? '') === 'buildings';
  }

  override getClassName(): string {
    return 'BuildingMaskPlugin';
  }

  override getUniforms() {
    return fragmentUniforms([
      { name: 'bellMaskMeta', size: 4, type: 'vec4' },
      { name: 'bellMaskQuads', size: 4, type: 'vec4', arraySize: BUILDING_MASK_MAX * 2 },
    ]);
  }

  override bindForSubMesh(ubo: UniformBuffer, scene: Scene): void {
    bindMaskUniforms(ubo, scene);
  }

  override hardBindForSubMesh(
    ubo: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    _subMesh: SubMesh,
  ): void {
    bindMaskUniforms(ubo, scene);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: /* glsl */ `
#ifdef ${BUILDING_MASK_DEFINE}
float bellMaskCross(vec2 a, vec2 b, vec2 p) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}
bool bellMaskInside(vec4 ab, vec4 cd, vec2 p) {
  vec2 a = ab.xy, b = ab.zw, c = cd.xy, d = cd.zw;
  float c0 = bellMaskCross(a, b, p);
  float c1 = bellMaskCross(b, c, p);
  float c2 = bellMaskCross(c, d, p);
  float c3 = bellMaskCross(d, a, p);
  return (c0 >= 0.0 && c1 >= 0.0 && c2 >= 0.0 && c3 >= 0.0) ||
         (c0 <= 0.0 && c1 <= 0.0 && c2 <= 0.0 && c3 <= 0.0);
}
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_FOG: /* glsl */ `
#ifdef ${BUILDING_MASK_DEFINE}
  if (bellMaskMeta.x > 0.5) {
    int bellMaskCount = int(bellMaskMeta.x);
    for (int bellMaskI = 0; bellMaskI < ${BUILDING_MASK_MAX}; bellMaskI++) {
      if (bellMaskI >= bellMaskCount) break;
      if (bellMaskInside(
            bellMaskQuads[bellMaskI * 2],
            bellMaskQuads[bellMaskI * 2 + 1],
            vPositionW.xz)) discard;
    }
  }
#endif
`,
    };
  }
}

export function isStandardMaterial(material: Material): material is StandardMaterial {
  return material instanceof StandardMaterial;
}
