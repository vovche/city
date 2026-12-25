// One sun-depth map of the school, drawn once when the model arrives: nothing in it moves and the
// school's sun stands still. It keeps the sun out of the rooms except through the windows.
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';

/** Middle of the shadowed square and its half size, school metres: the buildings and their yard. */
const CENTRE = new Vector3(-6, 0, -16);
const HALF_M = 52;
const SUN_DISTANCE_M = 90;

export interface SchoolShadow {
  /** Gives a school material the map and the matrix into it. */
  bind(material: ShaderMaterial): void;
  /** Draws the casters into the map as soon as their shader is ready. */
  draw(casters: AbstractMesh[]): void;
  dispose(): void;
}

export function createSchoolShadow(
  scene: Scene,
  toSchool: Matrix,
  sun: Vector3,
  size: number,
): SchoolShadow {
  const view = Matrix.LookAtRH(CENTRE.add(sun.scale(SUN_DISTANCE_M)), CENTRE, Vector3.Up());
  const projection = Matrix.OrthoOffCenterRH(
    -HALF_M,
    HALF_M,
    -HALF_M,
    HALF_M,
    1,
    2 * SUN_DISTANCE_M,
  );
  const lightMatrix = view.multiply(projection);
  const map = new RenderTargetTexture('school-site/shadow', size, scene, {
    generateMipMaps: false,
    samplingMode: Texture.NEAREST_SAMPLINGMODE,
  });
  map.wrapU = map.wrapV = Texture.CLAMP_ADDRESSMODE;
  map.clearColor = new Color4(1, 1, 1, 1);
  const depth = new ShaderMaterial(
    'school-site/depth',
    scene,
    {
      vertexSource: `precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 toSchool;
uniform mat4 lightMatrix;
void main() { gl_Position = lightMatrix * toSchool * world * vec4(position, 1.0); }`,
      fragmentSource: `precision highp float;
void main() {
  vec4 v = fract(gl_FragCoord.z * vec4(1.0, 255.0, 65025.0, 16581375.0));
  gl_FragColor = v - v.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
}`,
    },
    { attributes: ['position'], uniforms: ['world', 'toSchool', 'lightMatrix'] },
  );
  depth.backFaceCulling = false;
  depth.setMatrix('toSchool', toSchool);
  depth.setMatrix('lightMatrix', lightMatrix);
  let waiting: (() => void) | null = null;

  return {
    bind(material) {
      material.setTexture('shadowMap', map);
      material.setMatrix('lightMatrix', lightMatrix);
      material.setMatrix('toSchool', toSchool);
      material.setFloat('shadowTexel', 1 / size);
    },
    draw(casters) {
      map.renderList = casters;
      for (const mesh of casters) map.setMaterialForRendering(mesh, depth);
      map.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
      const observer = scene.onBeforeRenderObservable.add(() => {
        if (!casters.every(mesh => depth.isReady(mesh))) return;
        waiting?.();
        scene.customRenderTargets.push(map);
        map.resetRefreshCounter();
      });
      waiting = () => {
        scene.onBeforeRenderObservable.remove(observer);
        waiting = null;
      };
    },
    dispose() {
      waiting?.();
      const at = scene.customRenderTargets.indexOf(map);
      if (at >= 0) scene.customRenderTargets.splice(at, 1);
      map.dispose();
      depth.dispose();
    },
  };
}
