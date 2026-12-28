// Street-level ground look for the Okhtyrka city: asphalt with faint wear, repairs and a sheen
// towards the horizon; clean road paint; paving slabs with a light concrete kerb; dirt shoulders;
// green lawns; and world-space detail noise on the other zones so flat colours do not smear. Injected into StandardMaterial (classic look) from world position and the mesh
// UVs written by build_data.py.
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { RegisterMaterialPlugin } from '@babylonjs/core/Materials/materialPluginManager';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';

import { groundFamily, type GroundFamily } from './ground-family';
import { GROUND_NOISE_GLSL, LAWN_TINT_GLSL } from './lawn-look';

export { groundFamily, type GroundFamily } from './ground-family';

export const GROUND_PLUGIN_NAME = 'BellGround';
export const GROUND_ASPHALT_DEFINE = 'BELL_GROUND_ASPHALT';
export const GROUND_TRACKS_DEFINE = 'BELL_GROUND_TRACKS';
export const GROUND_PAVING_DEFINE = 'BELL_GROUND_PAVING';
export const GROUND_DIRT_DEFINE = 'BELL_GROUND_DIRT';
export const GROUND_MARKING_DEFINE = 'BELL_GROUND_MARKING';
export const GROUND_ZONE_DEFINE = 'BELL_GROUND_ZONE';
export const GROUND_LAWN_DEFINE = 'BELL_GROUND_LAWN';

/** Zones that are grass; fields, sand and banks keep their own soil look. */
const LAWN_ZONE = /(^|\/)(ground_grass_\d|green_[a-z_]+)(\/|$)/;

function textureLabel(material: Material): string {
  const texture = (material as StandardMaterial).diffuseTexture as
    ({ url?: string | null; name?: string } & object) | null | undefined;
  if (!texture) return '';
  return `${texture.name ?? ''} ${texture.url ?? ''}`;
}

/** Family of a live material: name marker/name first, then its diffuse texture name/url. */
export function materialGroundFamily(material: Material): GroundFamily {
  return groundFamily(material.name ?? '', textureLabel(material));
}

/** Repair patches lie in cells of one lane by this length, m. */
const PATCH_LENGTH_M = 13;
const LANE_M = 3.5;
/** Share of the cells that hold a patch. */
const PATCH_SHARE = 0.16;
/** Road UVs are metres / 4 in the road frame: x along it, y across from the centre line. */
const ROAD_UV_M = 4;

const SHADER_GLSL = /* glsl */ `
#if defined(${GROUND_ASPHALT_DEFINE})
{
#ifdef BELL_CITY_SURFACE
  if (bellSurfaceInfo.x <= 0.0)
#endif
  {
  vec2 cell = floor(vDiffuseUV);
  vec2 f = fract(vDiffuseUV);
  float r = bellGroundHash(cell + vec2(17.0, 5.0));
  if (r > 0.5) f = f.yx;
  if (fract(r * 7.31) > 0.5) f.x = 1.0 - f.x;
  if (fract(r * 13.17) > 0.5) f.y = 1.0 - f.y;
  // Stochastic dihedral tile within each tile cell (seamless because the tile wraps on all
  // edges). Multiply by the ratio so a merged batch's vertex-colour tint is kept.
  vec3 texOriginal = texture2D(diffuseSampler, vDiffuseUV).rgb;
  vec3 texRotated = texture2D(diffuseSampler, f).rgb;
  baseColor.rgb *= texRotated / max(texOriginal, vec3(0.15));
  }
  vec2 wp = vPositionW.xz;
  // Sun-bleached and oily stretches, tens of metres long and faint.
  float drift = bellGroundNoise(wp * 0.052 + 7.0) * 0.6 + bellGroundNoise(wp * 0.23 + 3.1) * 0.4;
  baseColor.rgb *= 0.90 + 0.20 * drift;
#ifdef ${GROUND_TRACKS_DEFINE}
  vec2 road = vDiffuseUV.xy * ${ROAD_UV_M.toFixed(1)};
  vec2 blur = max(fwidth(road), vec2(0.004));
  // Tyres polish two broad, barely darker paths per lane.
  float lane = abs(fract(road.y / ${LANE_M.toFixed(1)}) - 0.5) * ${LANE_M.toFixed(1)};
  baseColor.rgb *= 1.0 - 0.05 * drift * smoothstep(0.55, 0.0, abs(lane - 0.82));
  // Rectangular repairs with a sealed edge.
  vec2 slab = vec2(${PATCH_LENGTH_M.toFixed(1)}, ${LANE_M.toFixed(1)});
  vec2 slabId = floor(road / slab);
  float pick = bellGroundHash(slabId + 3.7);
  if (pick < ${PATCH_SHARE.toFixed(2)}) {
    float size = bellGroundHash(slabId + 11.9);
    vec2 halfSize = vec2(1.0 + 3.6 * size, 0.55 + 0.85 * fract(size * 7.7));
    vec2 centre = slab * 0.5 + (slab * 0.5 - halfSize - 0.15) * (2.0 * fract(size * vec2(17.3, 31.1)) - 1.0);
    vec2 q = abs(road - slabId * slab - centre) - halfSize;
    float d = max(q.x, q.y);
    float w = max(blur.x, blur.y);
    float inside = 1.0 - smoothstep(-w, w, d);
    float edge = (1.0 - smoothstep(0.02, 0.05 + w, abs(d))) * min(1.0, 0.05 / w);
    baseColor.rgb *= 1.0 + inside * (pick < ${(PATCH_SHARE / 3).toFixed(3)} ? 0.09 : -0.12) - 0.18 * edge;
  }
#endif
}
#endif
#if defined(${GROUND_PAVING_DEFINE})
{
  vec2 wp = vPositionW.xz;
  float dist = length(vEyePosition.xyz - vPositionW);
  float near = 1.0 - smoothstep(30.0, 110.0, dist);
  // vDiffuseUV.y = metres outside the asphalt edge / 2.4: the first 0.3 m is the kerb.
  float edge = vDiffuseUV.y * 2.4;
  float kerb = 1.0 - smoothstep(0.22, 0.34, edge);
  float grain = bellGroundNoise(wp * 2.7) - 0.5;
  vec3 kerbTone = vec3(1.0, 0.985, 0.95) * (0.96 + 0.08 * bellGroundNoise(wp * 1.9));
  baseColor.rgb = mix(baseColor.rgb, kerbTone, kerb);
  baseColor.rgb *= 0.90 + 0.20 * bellGroundNoise(wp * 0.37 + 5.0);
  baseColor.rgb *= 1.0 + near * grain * 0.10 * (1.0 - kerb);
}
#endif
#if defined(${GROUND_DIRT_DEFINE})
{
  vec2 wp = vPositionW.xz;
  float dist = length(vEyePosition.xyz - vPositionW);
  float near = 1.0 - smoothstep(25.0, 85.0, dist);
  float n1 = bellGroundNoise(wp * 0.53 + 2.0);
  float n2 = bellGroundNoise(wp * 2.9 + 7.0);
  baseColor.rgb *= 0.86 + 0.20 * n1 + near * (n2 - 0.5) * 0.20;
  float tuft = smoothstep(0.62, 0.82,
    bellGroundNoise(wp * 0.9 + 11.0) * 0.65 + bellGroundNoise(wp * 2.6) * 0.35);
  baseColor.rgb *= mix(vec3(1.0), vec3(0.76, 0.86, 0.64), tuft * 0.38);
}
#endif
#if defined(${GROUND_MARKING_DEFINE})
{
  vec2 wp = vPositionW.xz;
#ifdef DIFFUSE
  // Average the torn paint texture. Outlying tiles already use a solid colour.
  vec3 paint = texture2D(diffuseSampler, vDiffuseUV, 12.0).rgb;
  baseColor.rgb *= mix(paint / max(texture2D(diffuseSampler, vDiffuseUV).rgb, vec3(0.02)), vec3(1.0), 0.04);
#endif
  float close = 1.0 - smoothstep(18.0, 45.0, length(vEyePosition.xyz - vPositionW));
  float worn = bellGroundNoise(wp * 0.7 + 4.4);
  float grit = close * bellGroundNoise(wp * 23.0 + 1.9);
  baseColor.rgb *= (0.92 + 0.10 * worn) * (1.0 - 0.14 * grit * worn);
}
#endif
#if defined(${GROUND_ZONE_DEFINE})
{
  vec2 wp = vPositionW.xz;
  float dist = length(vEyePosition.xyz - vPositionW);
  float near = 1.0 - smoothstep(16.0, 75.0, dist);
  float fine = bellGroundNoise(wp * 2.9 + 2.2) * 0.6 + bellGroundNoise(wp * 7.7 + 5.5) * 0.4;
#ifdef ${GROUND_LAWN_DEFINE}
  baseColor.rgb *= bellLawnTint(wp) * mix(1.0, 0.84 + 0.32 * fine, near);
#else
  float gMacro = bellGroundNoise(wp * 0.072 + 4.3) * 0.58 + bellGroundNoise(wp * 0.19 + 1.7) * 0.42;
  float med = bellGroundNoise(wp * 0.58 + 9.1);
  baseColor.rgb *= 0.80 + 0.40 * gMacro;
  baseColor.rgb *= 0.86 + 0.28 * med;
  baseColor.rgb *= mix(1.0, 0.74 + 0.52 * fine, near);
#endif
}
#endif
`;

/** Asphalt catches the sky at a grazing angle, so a street brightens towards the horizon. */
const SHEEN_GLSL = /* glsl */ `
#if defined(${GROUND_ASPHALT_DEFINE})
{
  float grazing = 1.0 - clamp(viewDirectionW.y, 0.0, 1.0);
  color.rgb += vec3(0.60, 0.68, 0.78) * min(diffuseBase * 0.6, vec3(1.0)) * 0.16 * pow(grazing, 8.0);
}
#endif
`;

export class GroundPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, GROUND_PLUGIN_NAME, 216, {
      [GROUND_ASPHALT_DEFINE]: false,
      [GROUND_TRACKS_DEFINE]: false,
      [GROUND_PAVING_DEFINE]: false,
      [GROUND_DIRT_DEFINE]: false,
      [GROUND_MARKING_DEFINE]: false,
      [GROUND_ZONE_DEFINE]: false,
      [GROUND_LAWN_DEFINE]: false,
    });
    this._enable(true);
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    const family = materialGroundFamily(this._material);
    defines[GROUND_ASPHALT_DEFINE] = family === 'asphalt-road' || family === 'asphalt-plain';
    defines[GROUND_TRACKS_DEFINE] = family === 'asphalt-road';
    defines[GROUND_PAVING_DEFINE] = family === 'paving';
    defines[GROUND_DIRT_DEFINE] = family === 'dirt';
    defines[GROUND_MARKING_DEFINE] = family === 'marking';
    defines[GROUND_ZONE_DEFINE] = family === 'zone';
    defines[GROUND_LAWN_DEFINE] = family === 'zone' && LAWN_ZONE.test(this._material.name ?? '');
  }

  override getClassName(): string {
    return 'GroundPlugin';
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: GROUND_NOISE_GLSL + LAWN_TINT_GLSL,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: SHADER_GLSL,
      CUSTOM_FRAGMENT_BEFORE_FOG: SHEEN_GLSL,
    };
  }
}

/** Registers the ground plugin for every StandardMaterial created from now on (idempotent). */
export function registerGroundPlugin(): void {
  RegisterMaterialPlugin(GROUND_PLUGIN_NAME, material =>
    material instanceof StandardMaterial ? new GroundPlugin(material) : null,
  );
}
