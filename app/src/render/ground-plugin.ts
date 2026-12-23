// Street-level ground look for the Okhtyrka city: stochastic rotated asphalt tiling with lane
// wheel tracks, patches, cracks and faded markings; paving slabs with a light concrete kerb;
// dirt shoulders; and world-space detail noise on ground zones so flat zone colours do not
// smear up close. Injected into StandardMaterial (classic look) from world position and the mesh
// UVs written by build_data.py.
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { RegisterMaterialPlugin } from '@babylonjs/core/Materials/materialPluginManager';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';

import { groundFamily, type GroundFamily } from './ground-family';

export { groundFamily, type GroundFamily } from './ground-family';

export const GROUND_PLUGIN_NAME = 'BellGround';
export const GROUND_ASPHALT_DEFINE = 'BELL_GROUND_ASPHALT';
export const GROUND_TRACKS_DEFINE = 'BELL_GROUND_TRACKS';
export const GROUND_PAVING_DEFINE = 'BELL_GROUND_PAVING';
export const GROUND_DIRT_DEFINE = 'BELL_GROUND_DIRT';
export const GROUND_MARKING_DEFINE = 'BELL_GROUND_MARKING';
export const GROUND_ZONE_DEFINE = 'BELL_GROUND_ZONE';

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

const NOISE_GLSL = /* glsl */ `
float bellGroundHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float bellGroundNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = bellGroundHash(i);
  float b = bellGroundHash(i + vec2(1.0, 0.0));
  float c = bellGroundHash(i + vec2(0.0, 1.0));
  float d = bellGroundHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

const SHADER_GLSL = /* glsl */ `
#if defined(${GROUND_ASPHALT_DEFINE})
{
  vec2 auv = vDiffuseUV;
#ifdef BELL_CITY_SURFACE
  if (bellSurfaceInfo.x <= 0.0)
#endif
  {
  vec2 cell = floor(auv);
  vec2 f = fract(auv);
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
  float dist = length(vEyePosition.xyz - vPositionW);
  float near = 1.0 - smoothstep(28.0, 95.0, dist);
  float patches = bellGroundNoise(wp * 0.115) * 0.62 + bellGroundNoise(wp * 0.31 + 3.1) * 0.38;
  float patchMask = smoothstep(0.60, 0.76, patches);
  baseColor.rgb *= mix(1.0, 0.87, patchMask);
  // Sparse hairline cracks: a thin ridged contour, masked to a few zones and faded with distance.
  float crackField = bellGroundNoise(wp * 1.25 + 8.2);
  float crack = smoothstep(0.012, 0.0, abs(crackField - 0.5));
  crack *= smoothstep(0.70, 0.86, bellGroundNoise(wp * 0.11 + 1.3)) * (0.30 + 0.70 * near);
  baseColor.rgb *= 1.0 - 0.34 * crack;
  baseColor.rgb *= 1.0 + near * (bellGroundNoise(wp * 3.7) - 0.5) * 0.20;
#ifdef ${GROUND_TRACKS_DEFINE}
  // vDiffuseUV.y = lateral metres / 4 in the road frame; lanes repeat every 3.5 m.
  float lat = auv.y * 4.0;
  float lane = abs(fract((lat - 1.75) / 3.5 + 0.5) - 0.5) * 3.5;
  float track = smoothstep(0.34, 0.10, abs(lane - 0.82));
  track *= 0.62 + 0.38 * bellGroundNoise(vec2(auv.x * 1.9, auv.y * 1.4));
  baseColor.rgb *= mix(1.0, 0.82, track);
  float centre = smoothstep(0.42, 0.0, abs(lat));
  baseColor.rgb *= mix(1.0, 0.93, centre * 0.55);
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
  float fade = bellGroundNoise(wp * 0.21 + 4.4) * 0.6 + bellGroundNoise(wp * 0.83) * 0.4;
  float worn = mix(0.66, 1.08, smoothstep(0.30, 0.68, fade));
  float chip = smoothstep(0.58, 0.78, bellGroundNoise(wp * 4.4 + 1.9));
  baseColor.rgb *= worn * mix(1.0, 0.62, chip * 0.65);
}
#endif
#if defined(${GROUND_ZONE_DEFINE})
{
  vec2 wp = vPositionW.xz;
  float dist = length(vEyePosition.xyz - vPositionW);
  float near = 1.0 - smoothstep(16.0, 75.0, dist);
  float gMacro = bellGroundNoise(wp * 0.072 + 4.3) * 0.58 + bellGroundNoise(wp * 0.19 + 1.7) * 0.42;
  float med = bellGroundNoise(wp * 0.58 + 9.1);
  float fine = bellGroundNoise(wp * 2.9 + 2.2) * 0.6 + bellGroundNoise(wp * 7.7 + 5.5) * 0.4;
  baseColor.rgb *= 0.80 + 0.40 * gMacro;
  baseColor.rgb *= 0.86 + 0.28 * med;
  baseColor.rgb *= mix(1.0, 0.74 + 0.52 * fine, near);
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
  }

  override getClassName(): string {
    return 'GroundPlugin';
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: NOISE_GLSL,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: SHADER_GLSL,
    };
  }
}

/** Registers the ground plugin for every StandardMaterial created from now on (idempotent). */
export function registerGroundPlugin(): void {
  RegisterMaterialPlugin(GROUND_PLUGIN_NAME, material =>
    material instanceof StandardMaterial ? new GroundPlugin(material) : null,
  );
}
