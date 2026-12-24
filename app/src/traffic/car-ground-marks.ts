// The ground around the cars, one draw call for all of them: the dark contact patch under the
// body, its shadow on the sunny side and the pool of light in front of the headlamps at night.
import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Vector4 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { lightsCars } from '../render/lamps/lamp-sites';
import { groundShades, VEHICLE_KIND } from '../render/light/page-light-state';
import { isWindowNight } from '../render/window-plugin';
import { MATRIX_FLOATS } from './car-instances';
import { sunOf } from './car-paint-plugin';

const VISIBLE_M = 120;
const LIGHT_VISIBLE_M = 90;
const LIFT_M = 0.035;
/** The quad reaches this far past the body: the sun shadow of a car ends there. */
const MARGIN_M = 2;
const LIGHT_HALF_WIDTH_M = 3.4;
const LIGHT_LENGTH_M = 15;
const SIZE_ATTRIBUTE = 'carMark';
const SIZE_FLOATS = 4;
/** Longest shadow, m per metre of height: a low sun would throw it across the street. */
const LONGEST_SHADOW = 1.35;

const VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec4 carMark;
#include<instancesDeclaration>
uniform mat4 viewProjection;
uniform vec4 sun;
uniform vec3 eye;
varying vec2 vAt;
varying vec4 vMark;
varying vec2 vSun;
varying float vFade;
void main(void) {
#include<instancesVertex>
  vec2 reach = carMark.w > 0.0
    ? carMark.xy + ${MARGIN_M.toFixed(2)}
    : vec2(${LIGHT_HALF_WIDTH_M.toFixed(2)}, ${(LIGHT_LENGTH_M / 2).toFixed(2)});
  vec2 at = position.xz * reach;
  if (carMark.w <= 0.0) at.y -= carMark.y + ${(LIGHT_LENGTH_M / 2 - 0.4).toFixed(2)};
  vec4 world = finalWorld * vec4(at.x, ${LIFT_M.toFixed(3)}, at.y, 1.0);
  vAt = at;
  vMark = carMark;
  // The sun direction in car axes, metres per metre of height.
  vec2 across = normalize(finalWorld[0].xz);
  vec2 along = normalize(finalWorld[2].xz);
  vSun = vec2(dot(sun.xz, across), dot(sun.xz, along));
  vFade = 1.0 - smoothstep(${(VISIBLE_M * 0.7).toFixed(1)}, ${VISIBLE_M.toFixed(1)}, distance(world.xyz, eye));
  gl_Position = viewProjection * world;
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;
uniform vec4 sun;
varying vec2 vAt;
varying vec4 vMark;
varying vec2 vSun;
varying float vFade;
float box(vec2 p, vec2 size, float corner) {
  vec2 q = abs(p) - size + corner;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
}
void main(void) {
  if (vMark.w <= 0.0) {
    // Two cones that melt into one patch, brightest a few metres ahead.
    float ahead = -(vAt.y + vMark.y);
    float spread = 0.7 + ahead * 0.17;
    float side = exp(-pow((vAt.x - 0.55) / spread, 2.0)) + exp(-pow((vAt.x + 0.55) / spread, 2.0));
    float reach = smoothstep(0.0, 2.6, ahead) * (1.0 - smoothstep(4.0, ${(LIGHT_LENGTH_M - 0.6).toFixed(1)}, ahead));
    vec3 light = vec3(0.42, 0.36, 0.25) * side * reach * vFade;
    gl_FragColor = vec4(light, 0.0);
    return;
  }
  vec2 size = vMark.xy;
  float under = 1.0 - smoothstep(-0.42, 0.16, box(vAt, size, 0.45));
  float shade = under * 0.66;
  if (sun.w > 0.0) {
    // The body and the narrower cabin, dragged along the sun.
    vec2 low = vSun * vMark.z * 0.42;
    vec2 high = vSun * vMark.z * 0.92;
    float body = 1.0 - smoothstep(-0.16, 0.16, min(box(vAt - low * 0.5, size, 0.3), box(vAt - low, size, 0.3)));
    vec2 cabin = size * vec2(0.8, 0.52);
    float top = 1.0 - smoothstep(-0.22, 0.22, min(box(vAt - (low + high) * 0.5, cabin, 0.3), box(vAt - high, cabin, 0.3)));
    shade = max(shade, max(body, top) * sun.w);
  }
  gl_FragColor = vec4(0.0, 0.0, 0.0, shade * vFade);
}
`;

export interface CarGround {
  clear(): void;
  /** `from` holds the car's world matrix at `at`; sizes in model metres. */
  add(
    from: ArrayLike<number>,
    at: number,
    halfWidth: number,
    halfLength: number,
    height: number,
    lights: boolean,
    distance: number,
  ): void;
  flush(): void;
  dispose(): void;
}

function quad(): VertexData {
  const data = new VertexData();
  data.positions = [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1];
  data.indices = [0, 1, 2, 0, 2, 3];
  return data;
}

function markMaterial(scene: Scene): ShaderMaterial {
  const material = new ShaderMaterial(
    'cars/ground-marks',
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    {
      attributes: ['position', SIZE_ATTRIBUTE],
      uniforms: ['world', 'viewProjection', 'sun', 'eye'],
      needAlphaBlending: true,
    },
  );
  material.alphaMode = Constants.ALPHA_PREMULTIPLIED;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  // Pulled towards the camera, so that the road's own unevenness does not cut it.
  material.zOffset = -2;
  material.zOffsetUnits = -4;
  return material;
}

/** Strength of the sun shadow by day; the ground's own shade keeps some light. */
const SUN_SHADE = 0.42;

/** On pages the marks belong to the light of the town (render/light/babylon-light-shades.ts). */
function pageGround(scene: Scene): CarGround | null {
  const shades = groundShades(scene);
  if (!shades) return null;
  let night = false;
  return {
    clear() {
      shades.clear();
      // The lamp map lights the road before the cars, walls and trees too.
      night = isWindowNight(scene) && !lightsCars(scene);
    },
    add(from, at, halfWidth, halfLength, height, lights, distance) {
      if (distance > VISIBLE_M) return;
      shades.add(from, at, halfWidth, halfLength, height, VEHICLE_KIND.car);
      if (night && lights && distance < LIGHT_VISIBLE_M)
        shades.add(from, at, halfWidth, halfLength, height, VEHICLE_KIND.beam);
    },
    flush() {},
    dispose: () => shades.clear(),
  };
}

export function createCarGround(scene: Scene): CarGround {
  const onPages = pageGround(scene);
  if (onPages) return onPages;
  const mesh = new Mesh('cars/ground-marks', scene);
  quad().applyToMesh(mesh);
  const material = markMaterial(scene);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.thinInstanceEnablePicking = false;
  mesh.doNotSyncBoundingInfo = true;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();
  let matrices = new Float32Array(0);
  let sizes = new Float32Array(0);
  let used = 0;
  let night = false;
  const sunValue = new Vector4();

  const reserve = (capacity: number): void => {
    const [oldMatrices, oldSizes] = [matrices, sizes];
    matrices = new Float32Array(capacity * MATRIX_FLOATS);
    sizes = new Float32Array(capacity * SIZE_FLOATS);
    matrices.set(oldMatrices);
    sizes.set(oldSizes);
    mesh.thinInstanceSetBuffer('matrix', matrices, MATRIX_FLOATS, false);
    mesh.thinInstanceSetBuffer(SIZE_ATTRIBUTE, sizes, SIZE_FLOATS, false);
  };
  reserve(64);
  mesh.setEnabled(false);

  const put = (
    from: ArrayLike<number>,
    at: number,
    halfWidth: number,
    halfLength: number,
    height: number,
    shadow: number,
  ): void => {
    if ((used + 1) * MATRIX_FLOATS > matrices.length) reserve(used * 2);
    for (let i = 0; i < MATRIX_FLOATS; i++) matrices[used * MATRIX_FLOATS + i] = from[at + i]!;
    const size = used * SIZE_FLOATS;
    sizes[size] = halfWidth;
    sizes[size + 1] = halfLength;
    sizes[size + 2] = height;
    sizes[size + 3] = shadow;
    used++;
  };

  return {
    clear() {
      used = 0;
      // The lamp map of the pages lights the road before the cars, walls and trees too.
      night = isWindowNight(scene) && !lightsCars(scene);
    },
    add(from, at, halfWidth, halfLength, height, lights, distance) {
      if (distance > VISIBLE_M) return;
      put(from, at, halfWidth, halfLength, height, 1);
      if (night && lights && distance < LIGHT_VISIBLE_M)
        put(from, at, halfWidth, halfLength, height, 0);
    },
    flush() {
      if (mesh.isEnabled(false) !== used > 0) mesh.setEnabled(used > 0);
      if (used === 0) return;
      mesh.thinInstanceCount = used;
      mesh.thinInstancePartialBufferUpdate('matrix', used, 0);
      mesh.thinInstancePartialBufferUpdate(SIZE_ATTRIBUTE, used, 0);
      const sun = sunOf(scene);
      const { x, y, z } = sun?.direction ?? { x: 0, y: -1, z: 0 };
      const down = Math.max(-y, Math.hypot(x, z) / LONGEST_SHADOW, 1e-3);
      sunValue.set(x / down, 0, z / down, night || !sun ? 0 : SUN_SHADE);
      material.setVector4('sun', sunValue);
      const eye = scene.activeCamera?.globalPosition;
      if (eye) material.setVector3('eye', eye);
    },
    dispose() {
      mesh.dispose(false, false);
      material.dispose();
    },
  };
}
