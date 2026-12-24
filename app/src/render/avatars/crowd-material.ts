// The one material of all pedestrians. The mesh has no vertex attributes: the index names a person
// (row of the bone texture) and a vertex of the shared geometry texture, and the vertex shader reads
// both, so any mix of bodies, hair, hats and bags is a single draw.
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import {
  ANCHOR_BASE,
  BOX_MIN,
  BOX_SIZE,
  CROWD_BONE_COUNT,
  PALETTE_SLOTS,
  POSITION_STEPS,
  REGION,
  WEIGHT_STEPS,
} from './crowd-format';
import { BONE_TEXELS } from './crowd-pose';
import { PATTERN } from './crowd-wardrobe';

export const CROWD_PLUGIN = 'BellCrowd';
const CROWD_DEFINE = 'BELL_CROWD';
/** Runs beside the built-in plugins; the order among them does not matter. */
const PRIORITY = 230;

/** Index bits: vertex, then the row, then one that moves a prop to the second hand. */
export const VERTEX_BITS = 18;
export const ROW_BITS = 7;
export const SECOND_HAND_BIT = 1 << (VERTEX_BITS + ROW_BITS);
export const CROWD_ROWS = 1 << ROW_BITS;
export const GEOMETRY_TEXTURE_WIDTH = 1024;

/** Texels of a row after the bones: colours (4 packed in one), the print, the ground under them. */
export const PALETTE_TEXEL = CROWD_BONE_COUNT * BONE_TEXELS;
export const PRINT_TEXEL = PALETTE_TEXEL + PALETTE_SLOTS / 4;
export const GROUND_TEXEL = PRINT_TEXEL + 1;
export const ROW_TEXELS = GROUND_TEXEL + 1;

const f = (value: number): string => (Number.isInteger(value) ? `${value}.0` : `${value}`);
const vec3 = (v: readonly number[]): string => `vec3(${v.map(f).join(', ')})`;
const rgb = (hex: number): string =>
  vec3(
    [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map(c => Math.round((c / 255) * 1000) / 1000),
  );

/** Colours everybody shares, from REGION.eyeWhite on. */
const SHARED_COLORS: Record<number, number> = {
  [REGION.eyeWhite]: 0xf4f1ec,
  [REGION.dark]: 0x23201f,
  [REGION.lips]: 0xc4605a,
  [REGION.metal]: 0xb8bdc4,
  [REGION.leaf]: 0x4c9a4a,
  [REGION.paper]: 0xf3ead6,
  [REGION.straw]: 0xe0bd77,
};
const sharedColors = Object.entries(SHARED_COLORS)
  .map(([region, hex]) => `region == ${region} ? ${rgb(hex)} :`)
  .join('\n    ');

const VERTEX_DEFINITIONS = /* glsl */ `
#ifdef ${CROWD_DEFINE}
uniform highp usampler2D bellCrowdGeometry;
uniform highp sampler2D bellCrowdRows;
varying vec3 vBellCrowdNormal;
varying vec4 vBellCrowdColor;
varying vec4 vBellCrowdRest;
varying vec4 vBellCrowdPrint;
vec3 bellTurn(vec4 q, vec3 v) {
  vec3 t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}
vec3 bellUnpackColor(float packed) {
  int c = int(packed);
  return vec3(float((c >> 16) & 255), float((c >> 8) & 255), float(c & 255)) / 255.0;
}
void bellBone(int row, int bone, float weight, vec3 p, vec3 n, inout vec3 outP, inout vec3 outN) {
  if (weight <= 0.0) return;
  vec4 turn = texelFetch(bellCrowdRows, ivec2(bone * ${BONE_TEXELS}, row), 0);
  vec4 place = texelFetch(bellCrowdRows, ivec2(bone * ${BONE_TEXELS} + 1, row), 0);
  outP += weight * (place.xyz + bellTurn(turn, p * place.w));
  outN += weight * bellTurn(turn, n);
}
#endif
`;

const VERTEX_BEGIN = /* glsl */ `
#ifdef ${CROWD_DEFINE}
vec3 bellCrowdP = vec3(0.0);
{
  int id = gl_VertexID;
  int row = (id >> ${VERTEX_BITS}) & ${CROWD_ROWS - 1};
  int hand = id >> ${VERTEX_BITS + ROW_BITS};
  int vertex = id & ${(1 << VERTEX_BITS) - 1};
  uvec4 w = texelFetch(bellCrowdGeometry,
    ivec2(vertex % ${GEOMETRY_TEXTURE_WIDTH}, vertex / ${GEOMETRY_TEXTURE_WIDTH}), 0);
  vec3 rest = ${vec3(BOX_MIN)} + vec3(float(w.x & 65535u), float(w.x >> 16u), float(w.y & 65535u))
    * ${f(BOX_SIZE)} / ${f(POSITION_STEPS)};
  vec2 oct = vec2(float((w.y >> 16u) & 255u), float(w.y >> 24u)) / 127.5 - 1.0;
  vec3 n = vec3(oct, 1.0 - abs(oct.x) - abs(oct.y));
  float under = max(-n.z, 0.0);
  n.xy -= vec2(n.x < 0.0 ? -under : under, n.y < 0.0 ? -under : under);
  n = normalize(n);
  ivec3 bones = ivec3(int(w.z & 31u), int((w.z >> 5u) & 31u), int((w.z >> 10u) & 31u));
  if (bones.x >= ${ANCHOR_BASE}) bones.x += hand;
  int region = int((w.z >> 15u) & 31u);
  float w0 = float((w.z >> 20u) & 63u) / ${f(WEIGHT_STEPS)};
  float w1 = float((w.z >> 26u) & 63u) / ${f(WEIGHT_STEPS)};
  vec3 turned = vec3(0.0);
  bellBone(row, bones.x, w0, rest, n, bellCrowdP, turned);
  bellBone(row, bones.y, w1, rest, n, bellCrowdP, turned);
  bellBone(row, bones.z, 1.0 - w0 - w1 < 0.008 ? 0.0 : 1.0 - w0 - w1, rest, n, bellCrowdP, turned);
  vBellCrowdNormal = turned;
  vec3 color;
  if (region < ${PALETTE_SLOTS}) {
    vec4 four = texelFetch(bellCrowdRows, ivec2(${PALETTE_TEXEL} + region / 4, row), 0);
    color = bellUnpackColor(four[region % 4]);
  } else {
    color = ${sharedColors} vec3(1.0);
  }
  vBellCrowdColor = vec4(color, float(w.w & 255u) / 255.0);
  vec4 print = texelFetch(bellCrowdRows, ivec2(${PRINT_TEXEL}, row), 0);
  vBellCrowdRest = vec4(rest * print.z, region == ${REGION.skin} ? 1.0 : 0.0);
  vBellCrowdPrint = vec4(bellUnpackColor(print.y), region == ${REGION.shirt} ? print.x : 0.0);
}
#endif
`;

const FRAGMENT_DEFINITIONS = /* glsl */ `
#ifdef ${CROWD_DEFINE}
varying vec3 vBellCrowdNormal;
varying vec4 vBellCrowdColor;
varying vec4 vBellCrowdRest;
varying vec4 vBellCrowdPrint;
/** Share of a stripe of half width w at x, softened to the pixel size. */
float bellStripe(float x, float w) {
  float d = abs(fract(x) - 0.5);
  float soft = max(fwidth(x), 0.0001);
  return mix(1.0 - smoothstep(w - soft, w + soft, d), 2.0 * w, clamp(soft * 2.0 - 0.6, 0.0, 1.0));
}
float bellDisc(float d, float r) {
  float soft = max(fwidth(d), 0.0001);
  return 1.0 - smoothstep(r - soft, r + soft, d);
}
/** Unrolls the cloth: around the body and down it, or around a sleeve and along it. */
vec2 bellCloth(vec3 p) {
  if (abs(p.x) > 0.115 && p.y > 0.6) return vec2(p.z, p.x);
  return vec2(atan(p.x, abs(p.z) + 0.02) * sign(p.z) * 0.12, p.y);
}
/** Cover of the print; p is the rest place in body heights. */
float bellPrint(int kind, vec3 p) {
  if (kind == ${PATTERN.stripes}) return bellStripe(p.y * 34.0, 0.24);
  if (kind == ${PATTERN.plaid})
    return 0.45 * bellStripe(p.y * 22.0, 0.22) + 0.45 * bellStripe(bellCloth(p).x * 22.0, 0.22);
  if (kind == ${PATTERN.dots}) {
    vec2 cell = bellCloth(p) * 30.0;
    cell.x += 0.5 * mod(floor(cell.y), 2.0);
    return bellDisc(length(fract(cell) - 0.5), 0.24);
  }
  if (kind == ${PATTERN.block}) return bellDisc(0.72 - p.y, 0.0);
  float front = step(0.02, p.z);
  if (kind == ${PATTERN.emblem}) return front * bellDisc(length(vec2(p.x, p.y - 0.735)), 0.034);
  // Embroidery: a chain of diamonds down the chest and a thin edge on both sides.
  float inside = front * step(0.6, p.y);
  float diamond = abs(fract(p.y * 34.0) - 0.5) + abs(p.x) * 24.0;
  float edge = bellDisc(abs(abs(p.x) - 0.026), 0.0022);
  return inside * max(bellDisc(abs(diamond - 0.36), 0.12), edge);
}
#endif
`;

const FRAGMENT_COLOR = /* glsl */ `
#ifdef ${CROWD_DEFINE}
int bellPrintKind = int(vBellCrowdPrint.w + 0.5);
vec3 bellCrowdAlbedo = vBellCrowdColor.rgb;
if (bellPrintKind > 0)
  bellCrowdAlbedo = mix(bellCrowdAlbedo, vBellCrowdPrint.rgb, bellPrint(bellPrintKind, vBellCrowdRest.xyz));
// Fair skin would burn out in the sun.
bellCrowdAlbedo *= mix(vec3(1.0), vec3(0.95, 0.91, 0.88), vBellCrowdRest.w);
baseColor.rgb = bellCrowdAlbedo * mix(0.42, 1.0, vBellCrowdColor.a);
normalW = normalize(vBellCrowdNormal);
if (!gl_FrontFacing) normalW = -normalW;
// Light goes a little way under the skin, so it has no hard terminator.
normalW = normalize(mix(normalW, viewDirectionW, 0.22 * vBellCrowdRest.w));
#endif
`;

/** A soft light edge: it lifts people off the street and takes the plastic look away. */
const FRAGMENT_RIM = /* glsl */ `
#ifdef ${CROWD_DEFINE}
float bellRim = 1.0 - clamp(dot(normalW, viewDirectionW), 0.0, 1.0);
bellRim *= bellRim * bellRim * (0.55 + 0.45 * normalW.y);
color.rgb += diffuseBase * mix(baseColor.rgb, vec3(1.0), 0.25) * bellRim * 0.55;
#endif
`;

export interface CrowdTextures {
  geometry: RawTexture;
  rows: RawTexture;
}

export class CrowdPlugin extends MaterialPluginBase {
  private readonly _textures: CrowdTextures;

  constructor(material: Material, textures: CrowdTextures) {
    super(material, CROWD_PLUGIN, PRIORITY, { [CROWD_DEFINE]: false });
    this._textures = textures;
    this._enable(true);
  }

  override getClassName(): string {
    return 'CrowdPlugin';
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines[CROWD_DEFINE] = true;
  }

  override isReadyForSubMesh(): boolean {
    return this._textures.geometry.isReady() && this._textures.rows.isReady();
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('bellCrowdGeometry', 'bellCrowdRows');
  }

  override bindForSubMesh(ubo: UniformBuffer): void {
    ubo.setTexture('bellCrowdGeometry', this._textures.geometry);
    ubo.setTexture('bellCrowdRows', this._textures.rows);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'vertex')
      return {
        CUSTOM_VERTEX_DEFINITIONS: VERTEX_DEFINITIONS,
        CUSTOM_VERTEX_MAIN_BEGIN: VERTEX_BEGIN,
        CUSTOM_VERTEX_UPDATE_POSITION: `
#ifdef ${CROWD_DEFINE}
positionUpdated = bellCrowdP;
#endif
`,
      };
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: FRAGMENT_DEFINITIONS,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: FRAGMENT_COLOR,
      CUSTOM_FRAGMENT_BEFORE_FOG: FRAGMENT_RIM,
    };
  }
}
