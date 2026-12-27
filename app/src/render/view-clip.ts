// Height slice of the city editor (L2): hides everything above N metres over the terrain under
// each fragment. The package heightfield gives the ground elevation in the shader, so the cut
// follows the hills instead of being one fixed world-height plane. Uniforms are live: switching
// the slice needs no shader recompile and never touches the session.
import { fragmentUniforms } from './fragment-uniforms';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Scene } from '@babylonjs/core/scene';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { getHeightfieldState } from './city-heightfield';

export const VIEW_CLIP_PLUGIN_NAME = 'BellViewClip';
export const VIEW_CLIP_DEFINE = 'BELL_VIEW_CLIP';
export const SLICE_MIN_M = 2;
export const SLICE_MAX_M = 60;

const sliceByScene = new WeakMap<Scene, number | null>();
/** Sky/effects and editor paint stay visible; the slice is about the city itself. */
const NOT_CLIPPED = /^(sky|cloud|horizon|star|moon|city-sky|edit\/)/i;

export function clampSlice(heightM: number | null): number | null {
  if (heightM === null || !Number.isFinite(heightM)) return null;
  return Math.min(SLICE_MAX_M, Math.max(SLICE_MIN_M, heightM));
}

export function setViewSlice(scene: Scene, heightM: number | null): void {
  const next = clampSlice(heightM);
  if (next === null) sliceByScene.delete(scene);
  else sliceByScene.set(scene, next);
}

export function viewSlice(scene: Scene): number | null {
  return sliceByScene.get(scene) ?? null;
}

function bindClipUniforms(ubo: UniformBuffer, scene: Scene): void {
  const hf = getHeightfieldState(scene);
  const slice = viewSlice(scene);
  if (!hf) {
    ubo.updateFloat4('bellViewHfA', 0, 0, 0, 0);
    ubo.updateFloat4('bellViewHfB', 0, 0, 0, 0);
    return;
  }
  ubo.setTexture('bellViewHfTex', hf.texture);
  ubo.updateFloat4('bellViewHfA', hf.meta.x0, hf.meta.z0, 1 / hf.meta.width, 1 / hf.meta.depth);
  ubo.updateFloat4(
    'bellViewHfB',
    hf.meta.groundMin,
    hf.meta.groundRange,
    slice ?? 0,
    slice === null ? 0 : 1,
  );
}

export class ViewClipPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, VIEW_CLIP_PLUGIN_NAME, 224, { [VIEW_CLIP_DEFINE]: false });
    this.registerForExtraEvents = true;
    this._enable(true);
  }

  override prepareDefines(defines: Record<string, unknown>, scene: Scene): void {
    defines[VIEW_CLIP_DEFINE] =
      getHeightfieldState(scene) !== undefined && !NOT_CLIPPED.test(this._material.name ?? '');
  }

  override getClassName(): string {
    return 'ViewClipPlugin';
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('bellViewHfTex');
  }

  override getUniforms() {
    return fragmentUniforms([
      { name: 'bellViewHfA', size: 4, type: 'vec4' },
      { name: 'bellViewHfB', size: 4, type: 'vec4' },
    ]);
  }

  override bindForSubMesh(ubo: UniformBuffer, scene: Scene): void {
    bindClipUniforms(ubo, scene);
  }

  override hardBindForSubMesh(
    ubo: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    _subMesh: SubMesh,
  ): void {
    bindClipUniforms(ubo, scene);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: /* glsl */ `
#ifdef ${VIEW_CLIP_DEFINE}
uniform sampler2D bellViewHfTex;
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_FOG: /* glsl */ `
#ifdef ${VIEW_CLIP_DEFINE}
  if (bellViewHfB.w > 0.5) {
    vec2 bellViewUv = (vPositionW.xz - bellViewHfA.xy) * bellViewHfA.zw;
    if (bellViewUv.x >= 0.0 && bellViewUv.y >= 0.0 && bellViewUv.x <= 1.0 && bellViewUv.y <= 1.0) {
      float bellViewGround = bellViewHfB.x + texture2D(bellViewHfTex, bellViewUv).g * bellViewHfB.y;
      if (vPositionW.y > bellViewGround + bellViewHfB.z) discard;
    }
  }
#endif
`,
    };
  }
}
