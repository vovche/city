// Scene fog for the volumetric-tree PBR materials, mixed the way the city StandardMaterials mix
// it. Babylon's PBR shader blends the (gamma-space) fog colour into its *linear* colour, which
// lifts dark foliage towards the haze far more than the surrounding streets: distant crowns turn
// pale blue-grey. The plugin turns the material's own fog off and blends in gamma space instead.
// It also drops instances beyond the tree range in the vertex shader, so whole thin-instance
// sectors can stay enabled while only trees inside the range ring cost fragments.
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { Scene } from '@babylonjs/core/scene';

export const TREE_FOG_PLUGIN_NAME = 'BellTreeFog';
export const TREE_FOG_DEFINE = 'BELL_TREE_FOG';
/** Display gamma used to move between the PBR linear colour and the StandardMaterial space. */
const DISPLAY_GAMMA = 2.2;

/** Fog factor (1 = clear) for scene fog parameters; mirrors classic-fog.ts per mode. */
export function treeFogFactor(
  mode: number,
  start: number,
  end: number,
  density: number,
  distanceM: number,
): number {
  if (mode === Scene.FOGMODE_LINEAR) {
    const t = Math.min(Math.max((distanceM - start) / Math.max(end - start, 1e-3), 0), 1);
    return 1 - t * t * (3 - 2 * t);
  }
  if (mode === Scene.FOGMODE_EXP) return Math.exp(-distanceM * density);
  if (mode === Scene.FOGMODE_EXP2) return Math.exp(-((distanceM * density) ** 2));
  return 1;
}

/** Live tree range shared by all tree materials, m (instances further away are not drawn). */
export interface TreeRangeState {
  rangeM: number;
}

const TREE_RANGE_VERTEX_GLSL = /* glsl */ `
#ifdef ${TREE_FOG_DEFINE}
if (length(finalWorld[3].xz - bellTreeEye.xz) > bellTreeEye.w) {
  // Whole instance outside clip space: every triangle is culled before rasterisation.
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
#endif
`;

const TREE_FOG_GLSL = /* glsl */ `
#ifdef ${TREE_FOG_DEFINE}
if (bellTreeFogP.x > 0.5) {
  float bellFogDist = length(vPositionW - vEyePosition.xyz);
  float bellFogK = 1.0;
  if (bellTreeFogP.x > 2.5) {
    float t = clamp((bellFogDist - bellTreeFogP.y) / max(bellTreeFogP.z - bellTreeFogP.y, 0.001), 0.0, 1.0);
    bellFogK = 1.0 - t * t * (3.0 - 2.0 * t);
  } else if (bellTreeFogP.x > 1.5) {
    float d = bellFogDist * bellTreeFogP.w;
    bellFogK = exp(-d * d);
  } else {
    bellFogK = exp(-bellFogDist * bellTreeFogP.w);
  }
  vec3 bellG = pow(max(finalColor.rgb, vec3(0.0)), vec3(1.0 / ${DISPLAY_GAMMA.toFixed(1)}));
  bellG = mix(bellTreeFogC.rgb, bellG, clamp(bellFogK, 0.0, 1.0));
  finalColor.rgb = pow(bellG, vec3(${DISPLAY_GAMMA.toFixed(1)}));
}
#endif
`;

export class TreeFogPlugin extends MaterialPluginBase {
  private readonly _range: TreeRangeState;

  constructor(material: Material, range: TreeRangeState) {
    // Runs after the foliage plugin's BEFORE_FOG code (priority 235) so SSS is fogged too.
    super(material, TREE_FOG_PLUGIN_NAME, 240, { [TREE_FOG_DEFINE]: false });
    this.registerForExtraEvents = true;
    this._range = range;
    material.fogEnabled = false;
    this._enable(true);
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines[TREE_FOG_DEFINE] = true;
  }

  override getClassName(): string {
    return 'TreeFogPlugin';
  }

  override getUniforms() {
    return {
      ubo: [
        { name: 'bellTreeFogP', size: 4, type: 'vec4' },
        { name: 'bellTreeFogC', size: 4, type: 'vec4' },
        { name: 'bellTreeEye', size: 4, type: 'vec4' },
      ],
      vertex: 'uniform vec4 bellTreeEye;',
      fragment: 'uniform vec4 bellTreeFogP;\nuniform vec4 bellTreeFogC;',
    };
  }

  private bindFog(ubo: UniformBuffer, scene: Scene): void {
    const on = scene.fogEnabled && scene.fogMode !== Scene.FOGMODE_NONE;
    ubo.updateFloat4(
      'bellTreeFogP',
      on ? scene.fogMode : 0,
      scene.fogStart,
      scene.fogEnd,
      scene.fogDensity,
    );
    const c = scene.fogColor;
    ubo.updateFloat4('bellTreeFogC', c.r, c.g, c.b, 1);
    const eye = scene.activeCamera?.globalPosition;
    ubo.updateFloat4('bellTreeEye', eye?.x ?? 0, eye?.y ?? 0, eye?.z ?? 0, this._range.rangeM);
  }

  override bindForSubMesh(ubo: UniformBuffer, scene: Scene): void {
    this.bindFog(ubo, scene);
  }

  override hardBindForSubMesh(
    ubo: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    _subMesh: SubMesh,
  ): void {
    this.bindFog(ubo, scene);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'vertex') return { CUSTOM_VERTEX_MAIN_END: TREE_RANGE_VERTEX_GLSL };
    if (shaderType !== 'fragment') return null;
    return { CUSTOM_FRAGMENT_BEFORE_FOG: TREE_FOG_GLSL };
  }
}
