// What the pilot of the race sees: the rings, the green frame under the bridge, the finish line
// across the canyon and the rivals on their gliders.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { GATES, RING_RADIUS_M, RIVALS, type Pose } from '../game/air-race';
import { createHangGlider, type HangGliderModel } from './hang-glider';

/** The frame under the bridge and the line of the finish: width, height and thickness, m. */
const FRAME = { wide: 60, high: 20, bar: 1.2 };
const LINE = { wide: 70, high: 24, bar: 1.4 };
const CHECKS = 14;
/** Hands off the bar the wing is level; the nose goes down with the speed (glider-play.ts). */
const PITCH_PER_MPS = -0.025;
const LEVEL_MPS = 11.5;

export interface RaceThings {
  /** `next`: the gate to fly to, brighter than the others. */
  show(passed: readonly boolean[], next: number, rivals: readonly (Pose | null)[]): void;
  hide(): void;
  dispose(): void;
}

export function createRaceThings(scene: Scene): RaceThings {
  const materials: StandardMaterial[] = [];
  const glow = (name: string, r: number, g: number, b: number): StandardMaterial => {
    const material = new StandardMaterial(name, scene);
    material.diffuseColor = new Color3(r, g, b);
    material.emissiveColor = new Color3(r * 0.7, g * 0.7, b * 0.7);
    material.specularColor = Color3.Black();
    material.fogEnabled = false;
    materials.push(material);
    return material;
  };
  const blue = glow('race-ring', 0.25, 0.85, 1);
  const gold = glow('race-next', 1, 0.6, 0.05);
  const green = glow('race-bridge', 0.15, 0.95, 0.35);
  const white = glow('race-white', 1, 1, 1);
  const black = glow('race-black', 0.03, 0.03, 0.03);
  const bar = (width: number, height: number, depth: number, look: StandardMaterial): Mesh => {
    const mesh = CreateBox('race-bar', { width, height, depth }, scene);
    mesh.material = look;
    return mesh;
  };
  /** Meshes of each gate, built about its middle and looking along z. */
  const gates = GATES.map(gate => {
    const parts: Mesh[] = [];
    const put = (mesh: Mesh, right: number, up: number): void => {
      const yaw = Math.atan2(gate.dx, gate.dz);
      mesh.position.set(
        gate.x + Math.cos(yaw) * right,
        gate.y + up,
        gate.z - Math.sin(yaw) * right,
      );
      mesh.rotation.y = yaw;
      parts.push(mesh);
    };
    if (gate.kind === 'ring') {
      const ring = CreateTorus(
        'race-ring',
        { diameter: RING_RADIUS_M * 2, thickness: 1.5, tessellation: 40 },
        scene,
      );
      ring.rotation.x = Math.PI / 2;
      put(ring, 0, 0);
    } else if (gate.kind === 'bridge') {
      const { wide, high, bar: thick } = FRAME;
      for (const side of [-1, 1]) {
        put(bar(wide, thick, thick, green), 0, (side * high) / 2);
        put(bar(thick, high, thick, green), (side * wide) / 2, 0);
      }
    } else {
      const { wide, high, bar: thick } = LINE;
      const step = wide / CHECKS;
      for (let i = 0; i < CHECKS; i++)
        for (const row of [0, 1])
          put(
            bar(step, step * 0.6, thick, (i + row) % 2 ? white : black),
            (i + 0.5) * step - wide / 2,
            high / 2 + row * step * 0.6,
          );
      for (const side of [-1, 1]) put(bar(thick, high, thick, white), (side * wide) / 2, 0);
    }
    return parts;
  });
  for (const mesh of gates.flat()) {
    mesh.isPickable = false;
    mesh.setEnabled(false);
  }
  const wings: HangGliderModel[] = RIVALS.map(({ colours }) =>
    createHangGlider(scene, { colours: colours.map(rgb => new Color3(...rgb)), pilot: true }),
  );
  /** A glider that has flown away waits under the ground of the canyon. */
  const away = (wing: HangGliderModel): void => wing.show(0, -1000, 0, 0, 0, 0);
  wings.forEach(away);

  return {
    show(passed, next, rivals) {
      gates.forEach((parts, i) => {
        for (const part of parts) {
          part.setEnabled(!passed[i]);
          if (GATES[i]!.kind === 'ring') part.material = i === next ? gold : blue;
        }
      });
      wings.forEach((wing, i) => {
        const pose = rivals[i];
        if (!pose) return away(wing);
        const pitch = pose.speed > 1 ? (pose.speed - LEVEL_MPS) * PITCH_PER_MPS : 0;
        wing.show(pose.x, pose.y, pose.z, pose.yaw, pose.bank, pitch);
      });
    },
    hide() {
      for (const mesh of gates.flat()) mesh.setEnabled(false);
      wings.forEach(away);
    },
    dispose() {
      for (const mesh of gates.flat()) mesh.dispose();
      for (const wing of wings) wing.dispose();
      for (const material of materials) material.dispose();
    },
  };
}
