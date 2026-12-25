// Bridge railing a car has gone through: the piece leaves the drawn run, its bars fly off, and
// later, when the player is away, it stands again.
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { CityCollision, RailBreak } from '../drive/city-collision';
import type { BridgeRailings } from '../render/bridge-railings';
import { createRigidBody, stepRigidBody, throwBody, type RigidBody } from './rigid-body';

const RESTORE_AFTER_S = 40;
const RESTORE_DISTANCE_M = 60;
/** Bars lying around at once. */
const MOST_BARS = 24;
const BARS_PER_PIECE = 6;
const STEP_S = 1 / 90;

export interface BridgeBreaks {
  smash(broken: readonly RailBreak[], vx: number, vz: number): void;
  update(dt: number, player: { x: number; z: number }): void;
  dispose(): void;
}

export interface BridgeBreaksOptions {
  scene: Scene;
  collision: CityCollision;
  railings(): BridgeRailings | null;
  groundAt(x: number, z: number): number;
}

export function createBridgeBreaks(options: BridgeBreaksOptions): BridgeBreaks {
  const { scene, collision } = options;
  const broken: (RailBreak & { age: number })[] = [];
  const bars: { body: RigidBody; mesh: Mesh }[] = [];
  const turn = new Matrix();

  const draw = ({ body, mesh }: (typeof bars)[number]): void => {
    const r = body.r;
    Matrix.FromValuesToRef(
      r[0]!,
      r[3]!,
      r[6]!,
      0,
      r[1]!,
      r[4]!,
      r[7]!,
      0,
      r[2]!,
      r[5]!,
      r[8]!,
      0,
      0,
      0,
      0,
      1,
      turn,
    );
    mesh.rotationQuaternion = Quaternion.FromRotationMatrix(turn);
    mesh.position.set(body.x, body.y, body.z);
  };

  const scatter = (from: number[], to: number[], vx: number, vz: number): void => {
    const material = options.railings()!.iron;
    const long = Math.hypot(to[0]! - from[0]!, to[2]! - from[2]!) || 1;
    for (let i = 0; i < BARS_PER_PIECE; i++) {
      const share = (i + 0.5) / BARS_PER_PIECE;
      const at = {
        x: from[0]! + (to[0]! - from[0]!) * share,
        y: from[1]! + 0.5,
        z: from[2]! + (to[2]! - from[2]!) * share,
      };
      // A handrail piece or an upright.
      const flat = i % 2 === 0;
      const size: [number, number, number] = flat ? [0.8, 0.07, 0.07] : [0.06, 0.9, 0.06];
      const body = createRigidBody(
        at,
        [size[0] / 2, size[1] / 2, size[2] / 2],
        (to[0]! - from[0]!) / long,
        (to[2]! - from[2]!) / long,
        6,
      );
      throwBody(
        body,
        vx * (0.6 + Math.random() * 0.5),
        2 + Math.random() * 3,
        vz * (0.6 + Math.random() * 0.5),
      );
      body.wx = (Math.random() - 0.5) * 8;
      body.wz = (Math.random() - 0.5) * 8;
      const mesh = CreateBox(
        'bridge-bar',
        { width: size[0], height: size[1], depth: size[2] },
        scene,
      );
      mesh.material = material;
      mesh.isPickable = false;
      bars.push({ body, mesh });
      draw(bars[bars.length - 1]!);
    }
    while (bars.length > MOST_BARS) bars.shift()!.mesh.dispose();
  };

  return {
    smash(pieces, vx, vz) {
      for (const piece of pieces) {
        broken.push({ ...piece, age: 0 });
        const ends = options.railings()?.cut(piece.x, piece.z);
        if (ends) scatter(ends.from, ends.to, vx, vz);
      }
    },
    update(dt, player) {
      for (const bar of bars) {
        if (bar.body.sleeping) continue;
        for (let left = dt; left > 0; left -= STEP_S)
          stepRigidBody(bar.body, Math.min(STEP_S, left), options.groundAt);
        draw(bar);
      }
      for (let i = broken.length - 1; i >= 0; i--) {
        const piece = broken[i]!;
        piece.age += dt;
        const away = Math.hypot(piece.x - player.x, piece.z - player.z);
        if (piece.age < RESTORE_AFTER_S || away < RESTORE_DISTANCE_M) continue;
        collision.mendRail(piece.id);
        options.railings()?.mend(piece.x, piece.z);
        broken.splice(i, 1);
      }
    },
    dispose() {
      for (const piece of broken.splice(0)) collision.mendRail(piece.id);
      for (const bar of bars.splice(0)) bar.mesh.dispose();
    },
  };
}
