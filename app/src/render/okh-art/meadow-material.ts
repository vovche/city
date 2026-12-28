/** Blades of grass as opaque triangles: their geometry, wind, thinning by distance and colour. */
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { TONE_LIGHT } from './surfaces';

/** Instance attribute: colour of the lawn under the tuft and its flower. */
export const MEADOW_TINT = 'bellMeadowTint';
/** Vertex attribute: signed half width and height along the blade. */
const BLADE = 'bellMeadowBlade';
const DEFINE = 'BELL_MEADOW';

/** Blades of a tuft: curved ones cost three triangles, short straight ones a single one. */
const CURVED_BLADES = 4;
const STRAIGHT_BLADES = 3;
/** Radius of a tuft, m. */
const TUFT_M = 0.3;
const BLADE_HEIGHT_M = [0.13, 0.27] as const;
const BLADE_HALF_WIDTH_M = 0.015;
const FLOWER_HALF_WIDTH_M = 0.034;
/** Turn between two blades, radians: the golden angle spreads any number of them evenly. */
const GOLDEN_ANGLE = 2.39996;
/** Seconds after which the wind clock starts over; long floats would make the blades jump. */
const WIND_CLOCK_S = 3600;
/** Below every id a scene hands out. */
const FIRST_DRAWN_ID = -1;

/**
 * One tuft. `position` runs along the middle of a blade, `blade.x` is the signed half width there
 * (the shader widens it across the view, so no blade is ever edge-on) and `blade.y` the height
 * along the blade; flowers have blade.y = 2 below and 3 above their middle.
 */
export function applyTuft(mesh: Mesh): void {
  const positions: number[] = [],
    blade: number[] = [],
    indices: number[] = [];
  const blades = CURVED_BLADES + STRAIGHT_BLADES;
  const [low, high] = BLADE_HEIGHT_M;
  for (let i = 0; i < blades; i++) {
    const curved = i < CURVED_BLADES;
    const angle = i * GOLDEN_ANGLE;
    const reach = TUFT_M * Math.sqrt((i + 0.5) / blades);
    const x = Math.cos(angle) * reach,
      z = Math.sin(angle) * reach;
    const height = curved ? high * (0.8 + 0.2 * Math.cos(i * 2.1)) : low + (high - low) * 0.3;
    // Blades fall outwards from the middle of the tuft, turned a little.
    const lean = height * (0.35 + 0.25 * Math.sin(i * 1.7));
    const lx = Math.cos(angle + 0.6) * lean,
      lz = Math.sin(angle + 0.6) * lean;
    const first = positions.length / 3;
    positions.push(x, 0, z, x, 0, z);
    blade.push(-BLADE_HALF_WIDTH_M, 0, BLADE_HALF_WIDTH_M, 0);
    if (curved) {
      positions.push(x + lx * 0.3, height * 0.58, z + lz * 0.3);
      positions.push(x + lx * 0.3, height * 0.58, z + lz * 0.3);
      blade.push(-BLADE_HALF_WIDTH_M * 0.75, 0.58, BLADE_HALF_WIDTH_M * 0.75, 0.58);
      indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
    }
    const tip = positions.length / 3;
    positions.push(x + lx, height, z + lz);
    blade.push(0, 1);
    indices.push(tip - 2, tip - 1, tip);
  }
  // A flower head: a diamond across the view.
  const head = positions.length / 3;
  for (let k = 0; k < 4; k++) positions.push(0.05, high * 1.02, 0.02);
  blade.push(-FLOWER_HALF_WIDTH_M, 2.5, 0, 2, FLOWER_HALF_WIDTH_M, 2.5, 0, 3);
  indices.push(head, head + 1, head + 2, head, head + 2, head + 3);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  // Lit like the soil it stands on.
  data.normals = positions.map((_, i) => (i % 3 === 1 ? 1 : 0));
  data.applyToMesh(mesh);
  mesh.setVerticesData(BLADE, blade, false, 2);
}

const VERTEX = /* glsl */ `
#ifdef ${DEFINE}
{
  vec3 root = finalWorld[3].xyz;
  vec3 look = root - vEyePosition.xyz;
  float dist = length(look);
  float chance = fract(root.x * 7.31 + root.z * 3.17);
  // Blades sink into the lawn towards the edge of the meadow, each at its own distance.
  float edge = bellMeadow.y * (0.72 + 0.28 * chance);
  float grown = 1.0 - smoothstep(edge * 0.72, edge, dist);
  float up = ${BLADE}.y;
  float high = min(up, 1.0);
  worldPos.y = mix(root.y - 0.02, worldPos.y, grown);
  // A slow gust runs over the field; every tuft trembles in it on its own.
  float gust = 0.5 + 0.5 * sin(dot(root.xz, vec2(0.21, 0.13)) - bellMeadow.x * 1.15);
  float sway = 0.35 + 0.65 * gust + 0.35 * sin(bellMeadow.x * 3.7 + chance * 6.283);
  worldPos.xz += vec2(0.83, 0.55) * sway * high * high * (worldPos.y - root.y) * 0.34;
  // Thin out into fewer, wider blades: the same cover for less work and no shimmer.
  vec2 across = normalize(vec2(-look.z, look.x) + vec2(1e-4, 0.0));
  float wide = 1.0 + dist * 0.075;
  if (up > 1.5) {
    float shown = ${MEADOW_TINT}.a > 0.5 ? grown : 0.0;
    float size = (1.0 + dist * 0.04) * shown;
    worldPos.xz += across * ${BLADE}.x * size;
    worldPos.y += (up - 2.5) * ${(FLOWER_HALF_WIDTH_M * 2).toFixed(3)} * size;
    float kind = ${MEADOW_TINT}.a;
    vBellMeadow = kind < 1.5 ? vec3(1.0, 0.80, 0.08)
      : kind < 2.5 ? vec3(1.0, 0.99, 0.94)
      : kind < 3.5 ? vec3(0.93, 0.70, 0.80) : vec3(0.48, 0.56, 0.98);
    vBellMeadow *= up > 2.75 ? 1.1 : 0.92;
  } else {
    worldPos.xz += across * ${BLADE}.x * wide;
    // Shaded feet, sunlit tips; every tuft a little different.
    float light = mix(0.62, 1.34, high) * (0.88 + 0.24 * chance);
    vBellMeadow = ${MEADOW_TINT}.rgb * mix(1.0, light, 0.35 + 0.65 * grown) * mix(vec3(1.0), vec3(1.06, 1.0, 0.82), high);
  }
}
#endif
`;

class MeadowPlugin extends MaterialPluginBase {
  /** Distance at which the last blade is gone, m. */
  radius = 1;

  constructor(material: StandardMaterial) {
    super(material, 'BellMeadow', 206, { [DEFINE]: false });
    this.registerForExtraEvents = true; // hardBindForSubMesh
    this.doNotSerialize = true;
    this._enable(true);
  }
  override getClassName() {
    return 'MeadowPlugin';
  }
  override prepareDefines(defines: Record<string, unknown>) {
    defines[DEFINE] = true;
  }
  override getAttributes(attributes: string[]) {
    attributes.push(MEADOW_TINT, BLADE);
  }
  override getUniforms() {
    return {
      ubo: [{ name: 'bellMeadow', size: 4, type: 'vec4' }],
      // Babylon's scene block includes the eye. Without it only the fragment stage declares it.
      vertex: 'uniform vec4 bellMeadow;\nuniform vec4 vEyePosition;',
    };
  }
  override hardBindForSubMesh(
    ubo: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    _subMesh: SubMesh,
  ) {
    const seconds = (performance.now() / 1000) % WIND_CLOCK_S;
    ubo.updateFloat4('bellMeadow', seconds, this.radius, 0, 0);
  }
  override getCustomCode(shaderType: string): Record<string, string> {
    if (shaderType === 'vertex')
      return {
        CUSTOM_VERTEX_DEFINITIONS: `
#ifdef ${DEFINE}
attribute vec4 ${MEADOW_TINT};
attribute vec2 ${BLADE};
varying vec3 vBellMeadow;
#endif`,
        CUSTOM_VERTEX_UPDATE_WORLDPOS: VERTEX,
      };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef ${DEFINE}
varying vec3 vBellMeadow;
#endif`,
      // The light response of a toned lawn (surface-plugin.ts), so blade and soil match.
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
#ifdef ${DEFINE}
baseColor.rgb = vBellMeadow;
diffuseColor = vec3(${TONE_LIGHT.toFixed(2)});
#endif`,
    };
  }
}

export function createMeadowMaterial(scene: Scene) {
  const material = new StandardMaterial('city-meadow', scene);
  // Babylon draws opaque meshes in the order of this id. The blades go first, so the soil behind
  // them is rejected by depth instead of being shaded and painted over.
  material.uniqueId = FIRST_DRAWN_ID;
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  material.twoSidedLighting = false;
  const plugin = new MeadowPlugin(material);
  return { material, setRadius: (radius: number) => (plugin.radius = radius) };
}
