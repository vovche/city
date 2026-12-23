// Flat roofs for the Okhtyrka city: bitumen rolls with dark seams, per-roll tone, gravel grain
// and worn patches, all from the world XZ position; no textures, no extra meshes. The base
// colour comes from the GLB (`roof_flat`); the plugin only modulates it on upward faces.
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { RegisterMaterialPlugin } from '@babylonjs/core/Materials/materialPluginManager';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';

export const ROOF_PLUGIN_NAME = 'BellRoof';
export const ROOF_DEFINE = 'BELL_ROOF_LOOK';

/** Roll width and length (m) of the bitumen sheets, and the seam half-width (m). */
export const ROOF_ROLL_W_M = 1.1;
export const ROOF_ROLL_L_M = 6.5;
export const ROOF_SEAM_M = 0.035;

const ROOF_FAMILY = /(^|\/)roof_flat(\/|$)/i;

/** Whether a material is the flat-roof bitumen material (also inside a merged batch name). */
export function isRoofMaterial(material: Material): boolean {
  return ROOF_FAMILY.test(material.name ?? '');
}

export class RoofPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, ROOF_PLUGIN_NAME, 212, { [ROOF_DEFINE]: false });
    this._enable(true);
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines[ROOF_DEFINE] = isRoofMaterial(this._material);
  }

  override getClassName(): string {
    return 'RoofPlugin';
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: /* glsl */ `
#ifdef ${ROOF_DEFINE}
float bellRoofHash(vec2 p){
    vec3 p3 = fract(vec3(p.x, p.y, p.x) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
float bellRoofNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = bellRoofHash(i), b = bellRoofHash(i + vec2(1.0, 0.0));
  float c = bellRoofHash(i + vec2(0.0, 1.0)), d = bellRoofHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
#endif
`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: /* glsl */ `
#ifdef ${ROOF_DEFINE}
  {
    float roofK = smoothstep(0.55, 0.85, abs(normalize(vNormalW).y));
    vec2 rp = vPositionW.xz;
    float rollW = ${ROOF_ROLL_W_M.toFixed(2)};
    float rollL = ${ROOF_ROLL_L_M.toFixed(2)};
    float rollId = floor(rp.x / rollW);
    float rx = abs(fract(rp.x / rollW + 0.5) - 0.5) * rollW;
    float aaX = max(fwidth(rp.x), 0.012);
    float seamX = 1.0 - smoothstep(${ROOF_SEAM_M.toFixed(3)}, ${(ROOF_SEAM_M * 2.2).toFixed(3)} + aaX, rx);
    float shift = bellRoofHash(vec2(rollId, 9.1)) * 0.85;
    float ry = abs(fract(rp.y / rollL + shift + 0.5) - 0.5) * rollL;
    float aaZ = max(fwidth(rp.y), 0.012);
    float seamZ = 1.0 - smoothstep(0.02, 0.06 + aaZ, ry);
    float seam = max(seamX, seamZ);
    float tone = 0.84 + 0.30 * bellRoofHash(vec2(rollId, 3.3));
    float gravel = 0.90 + 0.20 * bellRoofHash(floor(rp * 2.7));
    float rpatch = bellRoofNoise(rp * 0.085 + vec2(4.0, 11.0));
    float stain = bellRoofNoise(rp * 0.31 + vec2(21.0, 7.0));
    vec3 rc = baseColor.rgb * tone * (0.82 + 0.34 * rpatch) * (0.94 + 0.12 * stain) * gravel;
    rc *= mix(vec3(0.94, 0.91, 0.86), vec3(1.05, 1.02, 0.97), rpatch);
    rc *= 1.0 - 0.42 * seam;
    baseColor.rgb = mix(baseColor.rgb, rc, roofK);
  }
#endif
`,
    };
  }
}

/** Registered by applyClassicLook next to the facade plugin; safe to call repeatedly. */
export function registerRoofPlugin(): void {
  RegisterMaterialPlugin(ROOF_PLUGIN_NAME, material =>
    material instanceof StandardMaterial ? new RoofPlugin(material) : null,
  );
}
