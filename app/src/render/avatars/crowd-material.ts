// On WebGL 2 the mesh has no vertex attributes: the index names a person
// (row of the bone texture) and a vertex of the shared geometry texture, and the vertex shader reads
// both, so any mix of bodies, hair, hats and bags is a single draw.
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import {
  ANCHOR_BASE,
  BOX_MIN,
  BOX_SIZE,
  CROWD_BONE_COUNT,
  MIX_STEPS,
  WARDROBE_PALETTE_SLOTS,
  POSITION_STEPS,
  REGION,
  WEIGHT_STEPS,
} from './crowd-format';
import { BONE_TEXELS } from './crowd-pose';
import { POLICE_COLORS } from './police-wardrobe';
import { PATTERN } from './crowd-pattern';
import { PRINT_GLSL } from './crowd-print';
import { ART_ATLAS_CELL, ART_ATLAS_COLUMNS, ART_ATLAS_PAD, ART_SLOTS } from './wardrobe-art';

export const CROWD_PLUGIN = 'BellCrowd';
const CROWD_DEFINE = 'BELL_CROWD';
const ART_DEFINE = 'BELL_WARDROBE_ART';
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
export const PRINT_TEXEL = PALETTE_TEXEL + WARDROBE_PALETTE_SLOTS / 4;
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
  [REGION.metal]: 0xb8bdc4,
  [REGION.leaf]: 0x4c9a4a,
  [REGION.paper]: 0xf3ead6,
  [REGION.straw]: 0xe0bd77,
  [REGION.policeVest]: POLICE_COLORS.navy,
};
const sharedColors = Object.entries(SHARED_COLORS)
  .map(([region, hex]) => `region == ${region} ? ${rgb(hex)} :`)
  .join('\n    ');

function vertexCode(attributes: boolean) {
  const read = (index: string | number) =>
    attributes ? `bellPose[${index}]` : `texelFetch(bellCrowdRows, ivec2(${index}, row), 0)`;
  const definitions = /* glsl */ `
#ifdef ${CROWD_DEFINE}
${
  attributes
    ? `attribute vec4 bellBones;
attribute vec4 bellMix;
attribute vec3 bellSurface;
uniform highp vec4 bellPose[${ROW_TEXELS}];`
    : `uniform highp usampler2D bellCrowdGeometry;
uniform highp sampler2D bellCrowdRows;`
}
varying vec3 vBellCrowdNormal;
varying vec4 vBellCrowdColor;
varying vec4 vBellCrowdRest;
varying vec4 vBellCrowdPrint;
vec3 bellTurn(vec4 q, vec3 v) {
  vec3 t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}
vec3 bellUnpackColor(float hex) {
  ${
    attributes
      ? 'return mod(floor(hex / vec3(65536.0, 256.0, 1.0)), 256.0) / 255.0;'
      : `int c = int(hex);
  return vec3(float((c >> 16) & 255), float((c >> 8) & 255), float(c & 255)) / 255.0;`
  }
}
vec3 bellRegionColor(int row, int region) {
  if ((region >= ${REGION.eyeWhite} && region <= ${REGION.straw}) || region == ${REGION.policeVest} || region >= ${WARDROBE_PALETTE_SLOTS})
    return ${sharedColors} vec3(1.0);
  vec4 four = ${read(`${PALETTE_TEXEL} + region / 4`)};
  ${
    attributes
      ? `int slot = region - (region / 4) * 4;
  return bellUnpackColor(slot == 0 ? four.x : slot == 1 ? four.y : slot == 2 ? four.z : four.w);`
      : 'return bellUnpackColor(four[region % 4]);'
  }
}
void bellBone(int row, int bone, float weight, vec3 p, vec3 n, inout vec3 outP, inout vec3 outN) {
  if (weight <= 0.0) return;
  vec4 turn = ${read(`bone * ${BONE_TEXELS}`)};
  vec4 place = ${read(`bone * ${BONE_TEXELS} + 1`)};
  outP += weight * (place.xyz + bellTurn(turn, p * place.w));
  outN += weight * bellTurn(turn, n);
}
#endif
`;

  const begin = /* glsl */ `
#ifdef ${CROWD_DEFINE}
vec3 bellCrowdP = vec3(0.0);
{
  ${
    attributes
      ? `int row = 0;
  vec3 rest = position;
  vec2 oct = bellSurface.xy;
  ivec3 bones = ivec3(bellBones.xyz);
  int region = int(bellBones.w);
  float w0 = bellMix.x;
  float w1 = bellMix.y;`
      : `int id = gl_VertexID;
  int row = (id >> ${VERTEX_BITS}) & ${CROWD_ROWS - 1};
  int hand = id >> ${VERTEX_BITS + ROW_BITS};
  int vertex = id & ${(1 << VERTEX_BITS) - 1};
  uvec4 w = texelFetch(bellCrowdGeometry,
    ivec2(vertex % ${GEOMETRY_TEXTURE_WIDTH}, vertex / ${GEOMETRY_TEXTURE_WIDTH}), 0);
  vec3 rest = ${vec3(BOX_MIN)} + vec3(float(w.x & 65535u), float(w.x >> 16u), float(w.y & 65535u))
    * ${f(BOX_SIZE)} / ${f(POSITION_STEPS)};
  vec2 oct = vec2(float((w.y >> 16u) & 255u), float(w.y >> 24u)) / 127.5 - 1.0;
  ivec3 bones = ivec3(int(w.z & 31u), int((w.z >> 5u) & 31u), int((w.z >> 10u) & 31u));
  if (bones.x >= ${ANCHOR_BASE}) bones.x += hand;
  int region = int(((w.z >> 15u) & 31u) | (((w.w >> 19u) & 1u) << 5u));
  float w0 = float((w.z >> 20u) & 63u) / ${f(WEIGHT_STEPS)};
  float w1 = float((w.z >> 26u) & 63u) / ${f(WEIGHT_STEPS)};`
  }
  vec3 n = vec3(oct, 1.0 - abs(oct.x) - abs(oct.y));
  float under = max(-n.z, 0.0);
  n.xy -= vec2(n.x < 0.0 ? -under : under, n.y < 0.0 ? -under : under);
  n = normalize(n);
  vec3 turned = vec3(0.0);
  bellBone(row, bones.x, w0, rest, n, bellCrowdP, turned);
  bellBone(row, bones.y, w1, rest, n, bellCrowdP, turned);
  bellBone(row, bones.z, 1.0 - w0 - w1 < 0.008 ? 0.0 : 1.0 - w0 - w1, rest, n, bellCrowdP, turned);
  vBellCrowdNormal = turned;
  vec3 color = bellRegionColor(row, region);
  float share = ${attributes ? 'bellMix.w' : `float((w.w >> 13u) & 63u) / ${f(MIX_STEPS)}`};
  if (share > 0.0) color = mix(color, bellRegionColor(row, ${attributes ? 'int(bellMix.z)' : 'int(((w.w >> 8u) & 31u) | (((w.w >> 20u) & 1u) << 5u))'}), share);
  vBellCrowdColor = vec4(color, region == ${REGION.glassesLens}
    ? bellRegionColor(row, ${REGION.glassesOpacity}).r : ${attributes ? 'bellSurface.z' : 'float(w.w & 255u) / 255.0'});
  vec4 print = ${read(PRINT_TEXEL)};
  vBellCrowdRest = vec4(vec3(rest.x, rest.y - print.w, rest.z) * print.z + vec3(0.0, 0.735, 0.0), float(region));
  bool field = int(print.x) == ${PATTERN.field} &&
    (region == ${REGION.pants} || region == ${REGION.policeVest});
  vBellCrowdPrint = vec4(bellUnpackColor(print.y), region == ${REGION.shirt} || field ? print.x : 0.0);
}
#endif
`;

  return { CUSTOM_VERTEX_DEFINITIONS: definitions, CUSTOM_VERTEX_MAIN_BEGIN: begin };
}

const VERTEX = vertexCode(false);
const WEBGL1_VERTEX = vertexCode(true);

const FRAGMENT_DEFINITIONS = /* glsl */ `
#ifdef ${CROWD_DEFINE}
varying vec3 vBellCrowdNormal;
varying vec4 vBellCrowdColor;
varying vec4 vBellCrowdRest;
varying vec4 vBellCrowdPrint;
${PRINT_GLSL}
#ifdef ${ART_DEFINE}
uniform sampler2D bellWardrobeArt;
vec4 bellArtCell(int row, int column, vec2 uv) {
  vec2 grid = vec2(${f(ART_ATLAS_COLUMNS)}, ${f(ART_SLOTS.length)});
  vec2 texel = vec2(float(column), float(row)) + mix(vec2(${f(ART_ATLAS_PAD / ART_ATLAS_CELL)}),
    vec2(${f(1 - ART_ATLAS_PAD / ART_ATLAS_CELL)}), clamp(uv, 0.0, 1.0));
  return texture2D(bellWardrobeArt, texel / grid);
}
vec3 bellGarmentArt(int region, vec3 rest, vec3 albedo) {
  int row = (region == ${REGION.shirt} || region == ${REGION.shirtTrim}) ? 0
    : (region == ${REGION.outer} || region == ${REGION.outerTrim}) ? 1
    : region == ${REGION.pants} ? 2 : region == ${REGION.prop} ? 3 : region == ${REGION.bag} ? 4 : -1;
  if (row < 0) return albedo;
  vec4 pattern = bellArtCell(row, 0, fract(bellCloth(rest) * 6.0));
  albedo = mix(albedo, pattern.rgb, pattern.a);
  if (row == 2) return albedo;
  bool front = rest.z >= 0.0;
  vec2 centre = vec2(row == 4 ? 0.21 : 0.0, row == 4 ? 0.46 : row == 3 ? 0.69 : 0.73);
  float width = row == 4 ? 0.24 : 0.16;
  vec2 uv = (rest.xy - centre) / width;
  uv = vec2(front ? uv.x : -uv.x, -uv.y) + 0.5;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0))) || abs(rest.z) < 0.032)
    return albedo;
  vec4 image = bellArtCell(row, row == 3 || front ? 1 : 2, uv);
  return mix(albedo, image.rgb, image.a);
}
#endif
#endif
`;

const FRAGMENT_COLOR = /* glsl */ `
#ifdef ${CROWD_DEFINE}
int bellPrintKind = int(vBellCrowdPrint.w + 0.5);
int bellClothRegion = int(vBellCrowdRest.w + 0.5);
if (bellClothRegion == ${REGION.glassesLens}) {
  vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
  float threshold = mod(cell.x * 5.0 + cell.y * 8.0 + floor(cell.y * 0.5) * 3.0, 16.0);
  if ((threshold + 0.5) / 16.0 > vBellCrowdColor.a) discard;
}
float bellSkin = bellClothRegion == ${REGION.skin} ? 1.0 : 0.0;
vec3 bellCrowdAlbedo = vBellCrowdColor.rgb;
if (bellPrintKind == ${PATTERN.field})
  bellCrowdAlbedo = bellField(vBellCrowdRest.xyz, bellCrowdAlbedo, bellClothRegion == ${REGION.policeVest});
else if (bellClothRegion == ${REGION.policeVest})
  bellCrowdAlbedo = mix(bellCrowdAlbedo, vec3(0.96), bellPolice(vBellCrowdRest.xyz));
else if (bellPrintKind > 0)
  bellCrowdAlbedo = mix(bellCrowdAlbedo, vBellCrowdPrint.rgb, bellPrint(bellPrintKind, vBellCrowdRest.xyz));
#ifdef ${ART_DEFINE}
bellCrowdAlbedo = bellGarmentArt(bellClothRegion, vBellCrowdRest.xyz, bellCrowdAlbedo);
#endif
// Fair skin would burn out in the sun.
bellCrowdAlbedo *= mix(vec3(1.0), vec3(0.95, 0.91, 0.88), bellSkin);
baseColor.rgb = bellCrowdAlbedo * (bellClothRegion == ${REGION.glassesLens} ? 1.0 : mix(0.42, 1.0, vBellCrowdColor.a));
normalW = normalize(vBellCrowdNormal);
if (!gl_FrontFacing) normalW = -normalW;
// Light goes a little way under the skin, so it has no hard terminator.
normalW = normalize(mix(normalW, viewDirectionW, 0.22 * bellSkin));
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
  private readonly _textures: CrowdTextures | null;
  private art: BaseTexture | null = null;

  constructor(material: Material, textures: CrowdTextures | null) {
    super(material, CROWD_PLUGIN, PRIORITY, { [CROWD_DEFINE]: false, [ART_DEFINE]: false });
    this._textures = textures;
    this.registerForExtraEvents = !textures;
    this._enable(true);
  }

  override getClassName(): string {
    return 'CrowdPlugin';
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines[CROWD_DEFINE] = true;
    defines[ART_DEFINE] = this.art !== null;
  }

  override isReadyForSubMesh(): boolean {
    return !this._textures || (this._textures.geometry.isReady() && this._textures.rows.isReady());
  }

  setArt(texture: BaseTexture | null): void {
    if (texture === this.art) return;
    this.art = texture;
    this.markAllDefinesAsDirty();
  }

  override getSamplers(samplers: string[]): void {
    if (this._textures) samplers.push('bellCrowdGeometry', 'bellCrowdRows');
    samplers.push('bellWardrobeArt');
  }

  override bindForSubMesh(ubo: UniformBuffer): void {
    if (this._textures) {
      ubo.setTexture('bellCrowdGeometry', this._textures.geometry);
      ubo.setTexture('bellCrowdRows', this._textures.rows);
    }
    if (this.art) ubo.setTexture('bellWardrobeArt', this.art);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'vertex')
      return {
        ...(this._textures ? VERTEX : WEBGL1_VERTEX),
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
