// The soft shadow of a fighter on the canvas under the lamps of the ring: one blurred stroke for every
// limb, darker and sharper the nearer the limb is to the floor. It shows where a foot stands, where a
// knee hangs and how high a body flies.
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { BONE, type PeopleBone } from '../avatars/people-bones';

/** From joint to joint, half the width of the limb, m. */
const LIMBS: readonly (readonly [PeopleBone, PeopleBone, number])[] = [
  ['pelvis', 'spine_03', 0.15],
  ['spine_03', 'head', 0.11],
  ['upperarm_l', 'lowerarm_l', 0.055],
  ['upperarm_r', 'lowerarm_r', 0.055],
  ['lowerarm_l', 'hand_l', 0.06],
  ['lowerarm_r', 'hand_r', 0.06],
  ['thigh_l', 'calf_l', 0.085],
  ['thigh_r', 'calf_r', 0.085],
  ['calf_l', 'foot_l', 0.06],
  ['calf_r', 'foot_r', 0.06],
  ['foot_l', 'ball_l', 0.065],
  ['foot_r', 'ball_r', 0.065],
];
/** How much wider the stroke gets for every metre up, and how dark the darkest one is. */
const SPREAD = 0.42;
const DARK = 0.85;
/** Above the canvas, m; the depth offset keeps it there from afar. */
const LIFT_M = 0.006;
const DEPTH_OFFSET = -2;
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const; // prettier-ignore

const VERTEX = /* glsl */ `
precision highp float;
uniform mat4 viewProjection;
attribute vec3 position;
attribute vec4 color;
varying vec4 vStroke;
void main(void) {
  vStroke = color;
  gl_Position = viewProjection * vec4(position, 1.0);
}
`;
// The stroke: across, along (both in widths of it), half its straight part, how dark.
const FRAGMENT = /* glsl */ `
precision highp float;
varying vec4 vStroke;
void main(void) {
  float away = length(vec2(vStroke.x, max(0.0, abs(vStroke.y) - vStroke.z)));
  float shade = 1.0 - smoothstep(0.0, 1.0, away);
  gl_FragColor = vec4(0.01, 0.015, 0.04, shade * vStroke.w);
}
`;

export interface RingShadow {
  /** `place`: the joints in the space of the ring; `yaw` turns them into the world. */
  draw(place: ArrayLike<number>, ring: { x: number; y: number; z: number; yaw: number }): void;
  setEnabled(on: boolean): void;
  dispose(): void;
}

export function createRingShadow(scene: Scene): RingShadow {
  const mesh = new Mesh('ring-shadow', scene);
  const positions = new Float32Array(LIMBS.length * 12);
  const strokes = new Float32Array(LIMBS.length * 16);
  const data = new VertexData();
  data.positions = positions;
  data.colors = strokes;
  data.indices = LIMBS.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map(k => k + i * 4));
  data.applyToMesh(mesh, true);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();
  const material = new ShaderMaterial(
    'ring-shadow',
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    { attributes: ['position', 'color'], uniforms: ['viewProjection'], needAlphaBlending: true },
  );
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.zOffset = DEPTH_OFFSET;
  mesh.material = material;

  return {
    draw(place, ring) {
      const [sin, cos] = [Math.sin(ring.yaw), Math.cos(ring.yaw)];
      LIMBS.forEach(([from, to, wide], i) => {
        const [a, b] = [BONE[from] * 3, BONE[to] * 3];
        const ends = [a, b].map(at => {
          const [x, z] = [place[at]!, place[at + 2]!];
          return [x * cos + z * sin, z * cos - x * sin] as const;
        });
        const high = Math.max(0, (place[a + 1]! + place[b + 1]!) / 2);
        const soft = wide + high * SPREAD;
        const [x, z] = [(ends[0]![0] + ends[1]![0]) / 2, (ends[0]![1] + ends[1]![1]) / 2];
        const [dx, dz] = [ends[1]![0] - ends[0]![0], ends[1]![1] - ends[0]![1]];
        const long = Math.hypot(dx, dz);
        const [ax, az] = long > 1e-4 ? [dx / long, dz / long] : [0, 1];
        const half = long / 2 / soft;
        const dark = (DARK * wide * (wide + long)) / (soft * (soft + long));
        CORNERS.forEach(([u, v], k) => {
          const across = u * soft;
          const along = v * (long / 2 + soft);
          const at = i * 12 + k * 3;
          positions[at] = ring.x + x + ax * along - az * across;
          positions[at + 1] = ring.y + LIFT_M;
          positions[at + 2] = ring.z + z + az * along + ax * across;
          strokes.set([u, v * (half + 1), half, dark], i * 16 + k * 4);
        });
      });
      mesh.updateVerticesData('position', positions);
      mesh.updateVerticesData('color', strokes);
    },
    setEnabled: on => mesh.setEnabled(on),
    dispose: () => mesh.dispose(false, true),
  };
}
