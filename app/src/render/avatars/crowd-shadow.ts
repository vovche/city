// Soft contact shadows of the whole crowd in one draw: a quad per row of the bone texture, laid on
// the ground and drawn out away from the sun.
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { groundShades } from '../light/page-light-state';
import { GROUND_TEXEL, ROW_TEXELS } from './crowd-material';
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

const vertex = (attributes: boolean) => /* glsl */ `
precision highp float;
uniform mat4 viewProjection;
uniform vec3 eye;
uniform vec3 away;
${attributes ? 'attribute vec3 position; attribute vec4 bellGround;' : 'uniform highp sampler2D rows;'}
varying vec3 vBlob;
void main(void) {
  ${
    attributes
      ? `vec4 ground = bellGround;
  vec2 uv = position.xy;`
      : `int row = gl_VertexID / ${CORNERS};
  int corner = gl_VertexID % ${CORNERS};
  vec4 ground = texelFetch(rows, ivec2(${GROUND_TEXEL}, row), 0);
  vec2 uv = vec2(corner == 1 || corner == 2 ? 1.0 : -1.0, corner >= 2 ? 1.0 : -1.0);`
  }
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
  /** WebGL 1 keeps the ground under each person on the quad itself. */
  uploadRows?(from: number, to: number): void;
  dispose(): void;
}

function shadowQuads(scene: Scene, rows: Float32Array, indices: Uint32Array, rowCount: number) {
  const mesh = new Mesh('ped-shadows', scene);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.doNotSyncBoundingInfo = true;
  const corners = new Float32Array(rowCount * CORNERS * 3);
  const grounds = new Float32Array(rowCount * CORNERS * 4);
  for (let row = 0; row < rowCount; row++)
    corners.set([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], row * CORNERS * 3);
  mesh.setVerticesData('position', corners);
  mesh.setVerticesData('bellGround', grounds, true, 4);
  mesh.setIndices(new Uint16Array(indices));
  // Once indexCount is shortened Babylon sorts transparent submeshes by their own bounds.
  mesh.subMeshes[0]!.setBoundingInfo(mesh.getBoundingInfo());
  mesh.isVisible = false;
  mesh.freezeWorldMatrix();
  return {
    mesh,
    setCount(count: number) {
      mesh.subMeshes[0]!.indexCount = count;
      mesh.isVisible = count > 0;
    },
    uploadRows(from: number, to: number) {
      if (from >= to) return;
      for (let row = from; row < to; row++) {
        const at = (row * ROW_TEXELS + GROUND_TEXEL) * 4;
        for (let corner = 0; corner < CORNERS; corner++) {
          const index = (row * CORNERS + corner) * 4;
          for (let i = 0; i < 4; i++) grounds[index + i] = rows[at + i]!;
        }
      }
      mesh.updateVerticesData('bellGround', grounds);
    },
    dispose: () => mesh.dispose(),
  };
}

export function createCrowdShadows(
  scene: Scene,
  rows: RawTexture | Float32Array,
  rowCount: number,
): CrowdShadows {
  const attributes = rows instanceof Float32Array;
  const shades = groundShades(scene);
  // On pages the sun and the eye come from the frame block.
  if (shades && !attributes)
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
    { vertexSource: vertex(attributes), fragmentSource: FRAGMENT },
    {
      attributes: attributes ? ['position', 'bellGround'] : [],
      uniforms: ['viewProjection', 'eye', 'away', 'opacity'],
      samplers: attributes ? [] : ['rows'],
      needAlphaBlending: true,
    },
  );
  if (!attributes) material.setTexture('rows', rows);
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.zOffset = DEPTH_OFFSET;
  const indices = new Uint32Array(rowCount * 6);
  for (let row = 0; row < rowCount; row++)
    indices.set(
      [0, 1, 2, 0, 2, 3].map(corner => row * CORNERS + corner),
      row * 6,
    );
  const quads = attributes
    ? shadowQuads(scene, rows, indices, rowCount)
    : createAttributelessMesh('ped-shadows', scene, indices, false);
  const { mesh, setCount, dispose } = quads;
  mesh.material = material;
  return {
    mesh,
    uploadRows: 'uploadRows' in quads ? quads.uploadRows : undefined,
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
