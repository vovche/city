// Soft contact shadows of the whole crowd in one draw: a quad per row of the bone texture, laid on
// the ground and drawn out away from the sun.
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { groundShades } from '../light/page-light-state';
import { GROUND_TEXEL } from './crowd-material';
import { createAttributelessMesh } from './crowd-mesh';

const CORNERS = 4;
/** Above the pavement, m; the depth offset does the rest on slopes. */
const LIFT_M = 0.025;
const DEPTH_OFFSET = -4;
const FADE_FROM_M = 35;
const FADE_TO_M = 70;
/** Length of the drawn-out part for a sun at 45°, m per metre of blob radius. */
const STRETCH = 1.5;
const OPACITY_DAY = 0.5;

const VERTEX = /* glsl */ `
precision highp float;
uniform mat4 viewProjection;
uniform vec3 eye;
uniform vec3 away;
uniform highp sampler2D rows;
varying vec3 vBlob;
void main(void) {
  int row = gl_VertexID / ${CORNERS};
  int corner = gl_VertexID % ${CORNERS};
  vec4 ground = texelFetch(rows, ivec2(${GROUND_TEXEL}, row), 0);
  vec2 uv = vec2(corner == 1 || corner == 2 ? 1.0 : -1.0, corner >= 2 ? 1.0 : -1.0);
  vec2 along = away.xz;
  vec2 across = vec2(-along.y, along.x);
  float stretch = 1.0 + away.y;
  vec2 offset = across * uv.x + along * (uv.y * stretch + away.y * 0.75);
  vec3 p = vec3(ground.x + offset.x * ground.w, ground.y + ${LIFT_M}, ground.z + offset.y * ground.w);
  float fade = 1.0 - smoothstep(${FADE_FROM_M}.0, ${FADE_TO_M}.0, distance(p, eye));
  vBlob = vec3(uv, fade);
  gl_Position = viewProjection * vec4(p, fade > 0.0 ? 1.0 : 0.0);
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;
uniform float opacity;
varying vec3 vBlob;
void main(void) {
  // Darkest under the feet, which are off the centre of the drawn-out blob.
  float body = 1.0 - smoothstep(0.0, 1.0, length(vBlob.xy));
  float feet = 1.0 - smoothstep(0.0, 0.55, length(vBlob.xy + vec2(0.0, 0.35)));
  gl_FragColor = vec4(0.02, 0.025, 0.04, opacity * vBlob.z * (0.55 * body + 0.45 * feet));
}
`;

export interface CrowdShadows {
  mesh: Mesh | null;
  /** Direction of the sunlight, and how dark the shadows are, 0 … 1. */
  setSun(direction: Vector3, strength: number): void;
  setEye(eye: Vector3): void;
  setRows(count: number): void;
  dispose(): void;
}

export function createCrowdShadows(scene: Scene, rows: RawTexture, rowCount: number): CrowdShadows {
  const shades = groundShades(scene);
  // On pages the sun and the eye come from the frame block.
  if (shades)
    return {
      mesh: null,
      setSun() {},
      setEye() {},
      setRows: count => shades.setPeople(rows, count),
      dispose: () => shades.setPeople(rows, 0),
    };
  const material = new ShaderMaterial(
    'ped-shadow',
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    {
      attributes: [],
      uniforms: ['viewProjection', 'eye', 'away', 'opacity'],
      samplers: ['rows'],
      needAlphaBlending: true,
    },
  );
  material.setTexture('rows', rows);
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.zOffset = DEPTH_OFFSET;
  const indices = new Uint32Array(rowCount * 6);
  for (let row = 0; row < rowCount; row++)
    indices.set(
      [0, 1, 2, 0, 2, 3].map(corner => row * CORNERS + corner),
      row * 6,
    );
  const { mesh, setCount, dispose } = createAttributelessMesh('ped-shadows', scene, indices, false);
  mesh.material = material;
  return {
    mesh,
    setSun(direction, strength) {
      const flat = Math.hypot(direction.x, direction.z) || 1;
      const stretch = Math.min(1, flat / Math.max(0.1, -direction.y)) * STRETCH * strength;
      material.setVector3(
        'away',
        direction.multiplyByFloats(1 / flat, 0, 1 / flat).addInPlaceFromFloats(0, stretch, 0),
      );
      material.setFloat('opacity', OPACITY_DAY * (0.6 + 0.4 * strength));
    },
    setEye: eye => void material.setVector3('eye', eye),
    setRows: count => setCount(count * 6),
    dispose() {
      dispose();
      material.dispose();
    },
  };
}
