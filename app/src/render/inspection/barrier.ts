import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import { ARM_M, PIVOT_M, offset, type Place } from '../../inspection/roadside';
import type { Lane } from '../../inspection/lane';
import { BusDetails } from '../bus-details';
import { detailedMesh, type Colour } from '../bus-parts';
import { groundShades } from '../light/page-light-state';
import { BLACK } from './van-fittings';

const WHITE: Colour = [0.951, 0.958, 0.941];
const RED: Colour = [0.925, 0.081, 0.043];
const STEEL: Colour = [0.401, 0.432, 0.479];
const YELLOW: Colour = [0.98, 0.73, 0.12];
const HINGE_M = 1.04;
const LIFT_RAD = 1.536;

export function checkpointKit() {
  const feet = new BusDetails(),
    arm = new BusDetails();
  const pivot = PIVOT_M;
  feet.boxes.push(
    [BLACK, 0.42, 0.116, 0.432, pivot, 0.063, 0],
    [STEEL, 0.39, 0.066, 0.401, pivot, 0.15, 0],
    [RED, 0.308, 1.003, 0.297, pivot, 0.65, 0],
    [BLACK, 0.323, 0.127, 0.31, pivot, 1.143, 0],
    [STEEL, 0.303, 0.024, 0.314, pivot, 1.068, 0],
    [BLACK, 0.269, 0.669, 0.024, pivot, 0.559, 0.15],
    [RED, 0.25, 0.642, 0.026, pivot, 0.559, 0.158],
    [BLACK, 0.053, 0.079, 0.047, pivot + 0.07, 0.781, 0.161],
  );
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++)
      feet.boxes.push([BLACK, 0.016, 0.016, 0.19, pivot + s * 0.152, 0.33 + 0.044 * i, 0]);
    for (const z of [-0.167, 0.167])
      feet.boxes.push([BLACK, 0.036, 0.038, 0.036, pivot + s * 0.165, 0.19, z]);
  }
  feet.boxes.push([YELLOW, 0.105, 0.032, 0.02, pivot, 0.819, 0.169]);
  for (let i = 0; i < 4; i++)
    feet.boxes.push([
      STEEL,
      0.035,
      0.035,
      0.02,
      pivot + ((i % 2) * 2 - 1) * 0.112,
      0.251 + Math.floor(i / 2) * 0.61,
      0.17,
    ]);
  arm.boxes.push(
    [WHITE, ARM_M, 0.123, 0.065, -ARM_M / 2, 0, 0],
    [STEEL, ARM_M, 0.016, 0.077, -ARM_M / 2, -0.064, 0],
  );
  const stripes = 10;
  for (let i = 0; i < stripes; i++)
    arm.boxes.push([RED, 0.195, 0.125, 0.07, (-(i + 0.5) * ARM_M) / stripes, 0, 0]);
  arm.turn(
    [0, 0, 0],
    [0, 0, 1],
    14,
    [
      [0.109, -0.066, 0, BLACK],
      [0.103, 0.051, 0, STEEL],
      [0.075, 0.064, 1, BLACK],
      [0.033, 0.074, 1, WHITE],
    ],
    true,
  );
  // A small octagonal stop sign, with a folded rim and raised letters.
  feet.tube(STEEL, 0.026, [pivot, 1.12, -0.035], [pivot, 1.753, -0.035], 8);
  feet.turn(
    [pivot, 1.69, 0],
    [0, 0, 1],
    8,
    [
      [0.323, -0.02, 0, STEEL],
      [0.323, 0.009, 0, WHITE],
      [0.3, 0.013, 1, WHITE],
      [0.292, 0.016, 1, RED],
    ],
    true,
  );
  // Stroke the octagon's STOP lettering in relief.
  for (const [i, letter] of [...'STOP'].entries()) {
    const x = pivot + (i - 1.5) * 0.11;
    const stroke = (dx: number, dy: number, w: number, h: number) =>
      feet.boxes.push([WHITE, w, h, 0.014, x + dx, 1.69 + dy, 0.025]);
    stroke(0, 0.067, 0.088, 0.021);
    if (letter === 'T') stroke(0, -0.006, 0.022, 0.134);
    else {
      if (letter !== 'P') stroke(0, -0.067, 0.088, 0.021);
      if (letter !== 'O') stroke(0, 0, 0.088, 0.021);
      if (letter === 'S') {
        stroke(-0.034, 0.033, 0.02, 0.061);
        stroke(0.034, -0.033, 0.02, 0.061);
      } else {
        stroke(-0.034, 0, 0.02, 0.144);
        stroke(0.034, letter === 'P' ? 0.033 : 0, 0.02, letter === 'P' ? 0.062 : 0.134);
      }
    }
  }
  for (const x of [pivot - ARM_M, pivot]) {
    const z = x > 0 ? -0.81 : 0;
    feet.boxes.push([BLACK, 0.281, 0.055, 0.281, x, 0.034, z]);
    feet.turn(
      [x, 0.05, z],
      [0, 1, 0],
      9,
      [
        [0.108, 0, 0, RED],
        [0.083, 0.173, 0.1, RED],
        [0.082, 0.176, 0.1, WHITE],
        [0.073, 0.258, 0.1, WHITE],
        [0.073, 0.259, 0.1, RED],
        [0.041, 0.487, 0.1, RED],
      ],
      true,
    );
  }
  return { feet: feet.data(), arm: arm.data() };
}

const HOOD_X = PIVOT_M + 0.496;
const HUB_DEPTH_M = 0.219;
const LENS_M = 0.154;
const LENS_Y = 1.56;
const LENSES = [0, 1, 2];
function signal() {
  const b = new BusDetails(),
    disc = new BusDetails();
  b.boxes.push([BLACK, 0.223, 0.521, 0.135, HOOD_X, LENS_Y, 0.018]);
  b.tube(STEEL, 0.039, [PIVOT_M, 0.83, -0.089], [HOOD_X, 0.83, -0.089], 8);
  b.tube(STEEL, 0.034, [HOOD_X, 0.83, -0.089], [HOOD_X, 1.783, -0.089], 8);
  b.tube(BLACK, 0.035, [HOOD_X, 1.417, -0.089], [HOOD_X, 1.417, 0.015], 8);
  for (const i of LENSES) {
    const y = LENS_Y + (1 - i) * LENS_M;
    b.turn(
      [HOOD_X, y, 0.064],
      [0, 0, 1],
      14,
      [
        [0.081, 0.001, 0.1, BLACK],
        [0.076, 0.046, 0.68, STEEL],
        [0.068, 0.048, 1, BLACK],
        [0.065, 0.044, 1, [0.081, 0.087, 0.096]],
      ],
      true,
    );
    b.boxes.push([BLACK, 0.164, 0.015, 0.122, HOOD_X, y + 0.074, 0.137]);
  }
  disc.turn(
    [0, 0, 0],
    [0, 0, 1],
    16,
    [
      [0.063, 0, 1, WHITE],
      [0.05, 0.011, 1, WHITE],
      [0.033, 0.014, 1, WHITE],
    ],
    true,
  );
  return { shell: b.data(), lens: disc.data() };
}

export function createBarrier(scene: Scene, stop: Place, kit: ReturnType<typeof checkpointKit>) {
  const part = (name: string, data: typeof kit.feet) =>
    detailedMesh(scene, 'inspection/' + name, data);
  const base = part('base', kit.feet),
    beam = part('arm', kit.arm);
  const hub = offset(stop, 0, HUB_DEPTH_M);
  base.position.set(hub.x, stop.y, hub.z);
  base.rotation.y = stop.yaw;
  beam.parent = base;
  beam.position.set(PIVOT_M, HINGE_M, HUB_DEPTH_M);
  groundShades(scene)?.follow(base, {
    width: 0.54,
    length: 0.57,
    height: 1,
    centre: [PIVOT_M, 0],
  });
  const detail = signal();
  const box = part('signal', detail.shell),
    light = part('beacon', detail.lens);
  box.parent = light.parent = base;
  const paint = new StandardMaterial('inspection/beacon', scene);
  paint.backFaceCulling = false;
  paint.diffuseColor.set(0, 0, 0);
  light.material = paint;
  return {
    show(lane: Pick<Lane, 'lift' | 'light'>) {
      beam.rotation.z = -lane.lift * LIFT_RAD;
      const colour = lane.light;
      const shift = colour === 'red' ? 1 : colour === 'amber' ? 0 : -1;
      light.position.set(HOOD_X, LENS_Y + shift * LENS_M, 0.12);
      if (shift === 1) paint.emissiveColor.set(1.38, 0.092, 0.032);
      else if (shift === 0) paint.emissiveColor.set(1.21, 0.647, 0.072);
      else paint.emissiveColor.set(0.012, 1.06, 0.328);
    },
    dispose() {
      base.dispose();
      paint.dispose();
    },
  };
}
