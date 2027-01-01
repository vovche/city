// Small things of a hockey match: the puck, snow from under the blades, the red lamps behind the
// goals and the machine that renews the ice in the breaks.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { PUCK, RINK, type PuckSpot } from '../../game/hockey';
import { boxBatch } from '../stadium-boxes';
import { BOARD_M, ICE_Y } from './rink-shape';

/** From the stands the real puck is a dot: it is drawn so many times larger. */
const PUCK_SCALE = 1.5;

export function createPuck(parent: Mesh) {
  const scene = parent.getScene();
  const puck = CreateCylinder(
    'rink/puck',
    { diameter: 2 * PUCK.radius, height: 2 * PUCK.half, tessellation: 18 },
    scene,
  );
  const material = new StandardMaterial('rink/puck', scene);
  material.diffuseColor = new Color3(0.03, 0.03, 0.035);
  material.specularColor = new Color3(0.15, 0.15, 0.15);
  puck.material = material;
  puck.parent = parent;
  puck.isPickable = false;
  puck.scaling.setAll(PUCK_SCALE);
  return {
    show({ x, y, z, seen }: PuckSpot, t: number): void {
      puck.setEnabled(seen);
      puck.position.set(x, ICE_Y + y + PUCK.half * PUCK_SCALE + 0.004, z);
      // A lifted puck wobbles.
      puck.rotation.set(y > 0.05 ? Math.sin(t * 31) * 0.35 : 0, t * 9, 0);
    },
    dispose: () => puck.dispose(false, true),
  };
}

const FLAKES = 220;
const FLAKE_S = 0.55;
const FLAKE_M = 0.055;
const CORNERS = [
  [-1, 0],
  [1, 0],
  [0, 1.7],
] as const;

/** Snow from under the blades: one draw of small flakes that fly up and fall. */
export function createSpray(parent: Mesh) {
  const scene = parent.getScene();
  const places = new Float32Array(FLAKES * 9);
  const flakes = Array.from({ length: FLAKES }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, left: 0 })); // prettier-ignore
  const mesh = new Mesh('rink/spray', scene);
  const data = new VertexData();
  data.positions = places;
  data.indices = Array.from({ length: FLAKES * 3 }, (_, i) => i);
  data.applyToMesh(mesh, true);
  const material = new StandardMaterial('rink/spray', scene);
  material.disableLighting = true;
  material.emissiveColor = new Color3(0.96, 0.98, 1);
  material.backFaceCulling = false;
  mesh.material = material;
  mesh.parent = parent;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  let next = 0;
  let alive = 0;
  return {
    /** Throws a few flakes from a place, on with the speed of who brakes there. */
    throw(x: number, z: number, vx: number, vz: number, strength: number): void {
      const count = Math.ceil(strength * 5);
      for (let i = 0; i < count; i++) {
        const flake = flakes[next]!;
        next = (next + 1) % FLAKES;
        const spread = (): number => (Math.random() - 0.5) * 1.6;
        Object.assign(flake, {
          ...{ x: x + spread() * 0.15, y: ICE_Y + 0.03, z: z + spread() * 0.15 },
          ...{ vx: vx * 0.7 + spread(), vy: 0.9 + Math.random() * 1.7, vz: vz * 0.7 + spread() },
          left: FLAKE_S * (0.6 + Math.random() * 0.4),
        });
      }
    },
    step(dt: number): void {
      const before = alive;
      alive = 0;
      flakes.forEach((flake, i) => {
        if (flake.left > 0) {
          flake.left -= dt;
          flake.vy -= 9 * dt;
          flake.x += flake.vx * dt;
          flake.y = Math.max(ICE_Y + 0.01, flake.y + flake.vy * dt);
          flake.z += flake.vz * dt;
          alive++;
        }
        const size = flake.left > 0 ? FLAKE_M * Math.min(1, flake.left * 5) : 0;
        const turn = i * 2.4;
        CORNERS.forEach(([side, up], k) => {
          const at = i * 9 + k * 3;
          places[at] = flake.x + Math.cos(turn) * side * size;
          places[at + 1] = flake.y + up * size * 0.6;
          places[at + 2] = flake.z + Math.sin(turn) * side * size;
        });
      });
      if (alive || before) mesh.updateVerticesData('position', places);
      mesh.setEnabled(alive > 0);
    },
    dispose: () => mesh.dispose(false, true),
  };
}

/** How bright a goal lamp is while it blinks. */
const GOAL_LAMP = 7;
/** The red lamps behind the goals; `end` is 1 for the goal at +x, −1 for the other, 0 for none. */
export function createGoalLamps(parent: Mesh) {
  const lamps = [-1, 1].map(end => {
    const lamp = CreateCylinder(
      'rink/goal-lamp',
      { diameter: 0.32, height: 0.34, tessellation: 14 },
      parent.getScene(),
    );
    const material = new StandardMaterial('rink/goal-lamp', parent.getScene());
    material.diffuseColor = new Color3(0.5, 0.04, 0.05);
    material.specularColor = Color3.Black();
    lamp.material = material;
    lamp.parent = parent;
    lamp.isPickable = false;
    lamp.position.set(end * (RINK.halfX + 0.14), ICE_Y + BOARD_M + 1.92, 0);
    return { end, lamp, material };
  });
  return {
    light(end: number, t: number): void {
      for (const { end: own, material } of lamps)
        material.emissiveColor.set(own === end ? (Math.sin(t * 14) > -0.3 ? GOAL_LAMP : 0.6) : 0.05, 0.02, 0.03); // prettier-ignore
    },
    dispose: () => lamps.forEach(({ lamp }) => lamp.dispose(false, true)),
  };
}

const LAP_S = 26;
const MACHINE_FROM_S = 45;
/** Comes out after the teams left and goes before they are back. */
export function createIceMachine(parent: Mesh) {
  const { box, finish } = boxBatch();
  const blue = 0x2f78c4;
  box(0, 0.75, 0, 3.4, 0.7, 1.9, blue);
  box(1.0, 1.35, 0, 1.3, 0.55, 1.8, 0xf4f7f9);
  box(-0.35, 1.5, 0, 1.1, 1.0, 1.7, 0xf4f7f9);
  box(-1.15, 1.25, 0.1, 0.5, 0.5, 0.6, 0x23272e);
  box(-1.35, 1.65, 0.1, 0.12, 0.5, 0.6, 0x23272e);
  box(-2.0, 0.35, 0, 0.9, 0.5, 2.2, 0x39424c);
  box(1.72, 0.8, 0, 0.06, 0.24, 1.4, 0xffe9a8);
  for (const x of [-0.95, 1.05])
    for (const z of [-0.9, 0.9]) box(x, 0.38, z, 0.76, 0.76, 0.3, 0x16181c);
  const mesh = finish('rink/machine', parent.getScene(), true);
  mesh.parent = parent;
  return {
    /** `since` seconds of a break of `long` seconds; null = the break is over. */
    show(since: number | null, long: number): void {
      const on = since !== null && since > MACHINE_FROM_S && since < long - MACHINE_FROM_S;
      mesh.setEnabled(on);
      if (!on) return;
      // Ovals that move to the middle of the ice, lap after lap.
      const laps = (since - MACHINE_FROM_S) / LAP_S;
      const inner = (laps * 0.17) % 1;
      const [wide, long2] = [(RINK.halfZ - 1.6) * (1 - 0.75 * inner), RINK.halfX - 5 - 7 * inner];
      const a = laps * 2 * Math.PI;
      const place = (angle: number): [number, number] => {
        const k = 2 / 3.2;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        return [Math.sign(c) * Math.abs(c) ** k * long2, Math.sign(s) * Math.abs(s) ** k * wide];
      };
      const [x, z] = place(a);
      const [x1, z1] = place(a + 0.05);
      mesh.position.set(x, ICE_Y, z);
      mesh.rotation.y = -Math.atan2(z1 - z, x1 - x);
    },
    dispose: () => mesh.dispose(false, true),
  };
}
