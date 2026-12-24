// Facade look for the Okhtyrka city: contact AO, macro tone variation, rain streaks and grime,
// panel seams with per-panel tone, a darker plinth for brick/panel blocks and a sky fill on
// shaded walls so they never collapse to black. Everything is computed from the world position
// and the material family, no extra textures. GLSL derives from tools/realism-lab/interior-plugin.ts
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { RegisterMaterialPlugin } from '@babylonjs/core/Materials/materialPluginManager';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Scene } from '@babylonjs/core/scene';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { compiledWith, registerPerMeshPlugin, type PerMeshPlugin } from './fast-draws';
import { NHA_DEFINE, isWindowNight, registerWindowPlugin } from './window-plugin';

export const FACADE_PLUGIN_NAME = 'BellFacade';
export const FACADE_DEFINE = 'BELL_FACADE_LOOK';
/** Test hook: `?shaderfail=facade` injects an invalid fragment line into the facade shader. */
const SHADER_FAIL_FACADE =
  typeof location !== 'undefined' &&
  new URLSearchParams(location.search).get('shaderfail') === 'facade';
const SHADER_FAIL_LINE = SHADER_FAIL_FACADE ? '\n    this_is_not_glsl;' : '';

/** Ground contact darkening: factor 0.62 at the base, 1 at this height above it (m). */
export const FACADE_AO_HEIGHT_M = 3.5;
export const FACADE_AO_FLOOR = 0.62;
/** Tone variation cell edge (m) and amplitude (±7 %); kept for the lab/tests. */
export const FACADE_TONE_CELL_M = 3;
export const FACADE_TONE_AMPLITUDE = 0.07;
/** Grime fades out over this height above the base (m). */
export const FACADE_GRIME_HEIGHT_M = 12;

/** Relief from the atlas companion: AO weight (1 = full) and normal strength. */
export const FACADE_RELIEF_AO = 0.85;
export const FACADE_RELIEF_NORMAL = 1.0;

/** Day sun direction used by lighting.ts: walls facing away from it get the sky fill. */
const SUN_TOWARD = 'normalize(vec3(10.0, 20.0, 8.0))';

/** Material or texture names of the facade families (materials: house_facade_tex, kit_atlas, panel_gray_tex, brick_*_tex). */
const FACADE_FAMILY = /house[-_]facade|kit[-_]atlas|panel[-_]gray|(^|[^a-z])brick[-_](red|white)/i;

/** Whether a material belongs to a facade family; checked on its name and its diffuse texture. */
export function isFacadeMaterial(material: Material): boolean {
  if (FACADE_FAMILY.test(material.name ?? '')) return true;
  const texture = (material as StandardMaterial).diffuseTexture as BaseTexture | null | undefined;
  if (!texture) return false;
  const label = (texture as { url?: string | null }).url ?? texture.name ?? '';
  return FACADE_FAMILY.test(label);
}

/** Wall family code for the shader: 0 other facades/kit atlas, 1 brick block, 2 concrete panel block. */
export function facadeKind(material: Material): number {
  const name = material.name ?? '';
  if (/panel[-_]gray/i.test(name)) return 2;
  if (/brick[-_](red|white)/i.test(name)) return 1;
  return 0;
}

/** One-storey houses: no rows of sills for the rain to run from. */
const COTTAGE = /^house[-_]/;

export class FacadePlugin extends MaterialPluginBase implements PerMeshPlugin {
  constructor(material: Material) {
    super(material, FACADE_PLUGIN_NAME, 215, { [FACADE_DEFINE]: false });
    this.registerForExtraEvents = true; // hardBindForSubMesh
    registerPerMeshPlugin(material, this);
    this._enable(true);
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines[FACADE_DEFINE] = isFacadeMaterial(this._material);
  }

  override getClassName(): string {
    return 'FacadePlugin';
  }

  override getUniforms() {
    return {
      ubo: [{ name: 'bellFacade', size: 4, type: 'vec4' }],
      fragment: 'uniform vec4 bellFacade;',
    };
  }

  /**
   * Frozen materials are shared by many meshes: the ground height, wall family and night flag
   * must be bound on every draw. x = base Y, y = wall family (0/1/2), z = night, w = 1 on a cottage.
   */
  override hardBindForSubMesh(
    ubo: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh,
  ): void {
    // The other shaders do not read it; writing it would upload the uniforms for nothing.
    if (this.readsMesh(subMesh)) this.bindMesh(ubo, scene, subMesh);
  }

  readsMesh(subMesh: SubMesh): boolean {
    return compiledWith(subMesh, FACADE_DEFINE);
  }

  bindMesh(ubo: UniformBuffer, scene: Scene, subMesh: SubMesh): void {
    const base = subMesh.getMesh().getBoundingInfo().boundingBox.minimumWorld.y;
    ubo.updateFloat4(
      'bellFacade',
      base,
      facadeKind(this._material),
      isWindowNight(scene) ? 1 : 0,
      COTTAGE.test(this._material.name ?? '') ? 1 : 0,
    );
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: /* glsl */ `
#ifdef ${FACADE_DEFINE}
float bellFaHash(vec2 p){
    vec3 p3 = fract(vec3(p.x, p.y, p.x) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
float bellFaNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = bellFaHash(i), b = bellFaHash(i + vec2(1.0, 0.0));
  float c = bellFaHash(i + vec2(0.0, 1.0)), d = bellFaHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
#endif
`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: /* glsl */ `
#ifdef ${FACADE_DEFINE}${SHADER_FAIL_LINE}
  {
    float fh = max(vPositionW.y - bellFacade.x, 0.0);
    vec3 fnrmW = normalize(vNormalW);
    float wallK = 1.0 - smoothstep(0.55, 0.85, abs(fnrmW.y));
    float fkind = bellFacade.y;
    vec3 fTan = normalize(cross(vec3(0.0, 1.0, 0.0), fnrmW + vec3(1e-4, 0.0, 1e-4)));
    float fs = dot(vPositionW, fTan);
    float fy = vPositionW.y;
    // macro tone: ~13 m patches + ~4 m drift, +-10-13 %, breaks the tile rhythm
    float n1 = bellFaNoise(vec2(fs * 0.077, fy * 0.093) + vec2(3.1, fkind * 5.0));
    // second octave: one smooth sine instead of a second value noise (cheaper per wall pixel)
    float n2 = 0.5 + 0.5 * sin(fs * 0.37 + fy * 0.23 + sin(fy * 0.11 + 1.7));
    float tone = 1.0 + (n1 - 0.5) * (0.20 + 0.07 * fkind) + (n2 - 0.5) * 0.08;
    vec3 tintShift = mix(vec3(0.97, 0.98, 1.01), vec3(1.03, 1.00, 0.96), n1);
    // concrete panels: per-panel tone, 3 m seam grid with a dark joint and light bevel
    float seam = 0.0;
    if (fkind > 1.5) {
      vec2 pu = vec2(fs / 3.0, fy / 3.0);
      vec2 pid = floor(pu);
      tone *= (0.90 + 0.20 * bellFaHash(pid + vec2(5.3, 1.7))) * 1.04;
      float du = abs(fract(pu.x + 0.5) - 0.5) * 3.0;
      float dv = abs(fract(pu.y + 0.5) - 0.5) * 3.0;
      float aa = max(fwidth(fs), 0.012);
      seam = max(1.0 - smoothstep(0.015, 0.045 + aa, du), 1.0 - smoothstep(0.015, 0.045 + aa, dv));
      float bevel = max(1.0 - smoothstep(0.03, 0.10 + aa, du), 1.0 - smoothstep(0.03, 0.10 + aa, dv));
      tone *= 1.0 - 0.36 * seam + 0.07 * (bevel - seam);
    }
    // brick blocks: soft drift along the courses so they don't read as one flat slab
    if (fkind > 0.5 && fkind < 1.5) tone *= 0.95 + 0.10 * bellFaNoise(vec2(fs / 5.0, fy / 1.7 + 9.3));
    // rain streaks: narrow columns, strongest under each floor's sill line, plus long washes
    float colId = floor(fs * 1.6 + 31.0);
    float colR = bellFaHash(vec2(colId, 3.7));
    float colR2 = fract(colR * 7.13 + 0.37);
    float phase = fract((fy - bellFacade.x) / 3.0);
    float underSill = smoothstep(0.12, 0.28, phase) * (1.0 - smoothstep(0.43, 0.47, phase));
    float wash = smoothstep(0.60, 0.95, colR) * underSill * (0.45 + 0.55 * colR2)
               * (1.0 - bellFacade.w);
    // long washes have soft sides: hard columns turned white gables into deck chairs
    float washAt = fs * 0.9 + 3.0;
    float washCol = mix(bellFaHash(vec2(floor(washAt), 1.3)), bellFaHash(vec2(floor(washAt) + 1.0, 1.3)),
                        smoothstep(0.0, 1.0, fract(washAt)));
    float washLong = smoothstep(0.62, 0.97, washCol) * (0.10 + 0.90 * smoothstep(4.0, 12.0, fh));
    float gr = clamp((wash + washLong * 0.5) * wallK * mix(0.55, 1.0, step(0.5, fkind)), 0.0, 0.8);
    // plinth band on brick/panel blocks: darker first metre above the ground line
    float plinth = (1.0 - smoothstep(0.75, 1.15, fh)) * wallK * step(0.5, fkind);
    float ao = mix(${FACADE_AO_FLOOR.toFixed(2)}, 1.0, smoothstep(0.0, ${FACADE_AO_HEIGHT_M.toFixed(1)}, fh));
    ao = mix(1.0, ao, max(wallK, 0.35));
#ifdef ${NHA_DEFINE}
    ao *= mix(1.0, bellNhaT.a, ${FACADE_RELIEF_AO.toFixed(2)});
#endif
    baseColor.rgb *= mix(vec3(1.0), tintShift, wallK);
    baseColor.rgb *= mix(1.0, tone, wallK) * ao;
    baseColor.rgb = mix(baseColor.rgb, baseColor.rgb * vec3(0.60, 0.59, 0.55), gr);
    baseColor.rgb = mix(baseColor.rgb, baseColor.rgb * vec3(0.54, 0.52, 0.48), plinth * 0.85);
  }
#endif
`,
      // Relief normal on (near-)vertical walls: x along the wall (to the right seen from outside), y up.
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: /* glsl */ `
#if defined(${FACADE_DEFINE}) && defined(${NHA_DEFINE})
  if (abs(normalW.y) < 0.5) {
    vec3 fT = normalize(cross(vec3(0.0, 1.0, 0.0), normalW));
    vec2 fn = (bellNhaT.rg * 2.0 - 1.0) * ${FACADE_RELIEF_NORMAL.toFixed(2)};
    normalW = normalize(normalW + fT * fn.x + vec3(0.0, 1.0, 0.0) * fn.y);
  }
#endif
`,
      // Sky fill on shaded walls: keeps sides turned away from the sun readable instead of black.
      CUSTOM_FRAGMENT_BEFORE_FOG: /* glsl */ `
#ifdef ${FACADE_DEFINE}
  {
    vec3 fnW = normalize(vNormalW);
    float wallK = 1.0 - smoothstep(0.55, 0.85, abs(fnW.y));
    float sunFace = dot(fnW, ${SUN_TOWARD});
    float shade = 1.0 - smoothstep(-0.25, 0.35, sunFace);
    float day = 1.0 - bellFacade.z;
    vec3 fill = baseColor.rgb * mix(vec3(0.05, 0.055, 0.065), vec3(0.30, 0.32, 0.38), shade);
    color.rgb += fill * wallK * day;
  }
#endif
`,
    };
  }
}

/**
 * Registers the plugin for every StandardMaterial created from now on (also the merged outdoor
 * batches, which are fresh materials). Safe to call repeatedly; the engine drops all global
 * plugins on disposal, so the app calls it again for the next scene.
 */
export function registerFacadePlugin(): void {
  registerWindowPlugin(); // window rooms share the facade families and the same lifetime
  RegisterMaterialPlugin(FACADE_PLUGIN_NAME, material =>
    material instanceof StandardMaterial ? new FacadePlugin(material) : null,
  );
}
