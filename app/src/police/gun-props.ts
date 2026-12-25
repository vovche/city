// What an officer holds (a baton, a taser, a pistol) and what a shot shows: a flash and a streak.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Weapon } from './armed';

export interface Hand {
  x: number;
  y: number;
  z: number;
  /** Where the officer faces. */
  yaw: number;
}

const SIZE: Record<Weapon, [number, number, number]> = {
  baton: [0.045, 0.045, 0.6],
  taser: [0.07, 0.11, 0.2],
  pistol: [0.05, 0.12, 0.24],
};
const COLOUR: Record<Weapon, [number, number, number]> = {
  baton: [0.05, 0.05, 0.06],
  taser: [0.95, 0.78, 0.1],
  pistol: [0.08, 0.08, 0.1],
};
const SHOT_S = 0.09;

export interface GunProps {
  /** The weapons in the hands this frame. */
  hold(weapon: Weapon | null, hands: readonly Hand[]): void;
  shot(from: Hand, to: { x: number; y: number; z: number }, weapon: Weapon): void;
  update(dt: number): void;
  dispose(): void;
}

export function createGunProps(scene: Scene): GunProps {
  const paint = (name: string, [r, g, b]: [number, number, number], glow: number) => {
    const material = new StandardMaterial(`police/${name}`, scene);
    material.diffuseColor = new Color3(r, g, b);
    material.emissiveColor = new Color3(r * glow, g * glow, b * glow);
    material.specularColor = Color3.Black();
    return material;
  };
  const materials = {
    baton: paint('marker-baton', COLOUR.baton, 0.2),
    taser: paint('marker-taser', COLOUR.taser, 0.6),
    pistol: paint('marker-pistol', COLOUR.pistol, 0.2),
    flash: paint('marker-flash', [1, 0.85, 0.4], 1),
  };
  const box = (size: [number, number, number], material: StandardMaterial): Mesh => {
    const [width, height, depth] = size;
    const mesh = CreateBox('police/weapon', { width, height, depth }, scene);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return mesh;
  };
  const held: Mesh[] = [];
  let kind: Weapon | null = null;
  const flash = box([0.16, 0.16, 0.16], materials.flash);
  const streak = box([0.015, 0.015, 1], materials.flash);
  let shotS = 0;

  return {
    hold(weapon, hands) {
      if (weapon !== kind) {
        for (const mesh of held) mesh.dispose();
        held.length = 0;
        kind = weapon;
      }
      if (!weapon) return;
      while (held.length < hands.length) held.push(box(SIZE[weapon], materials[weapon]));
      held.forEach((mesh, i) => {
        const hand = hands[i];
        mesh.setEnabled(hand !== undefined);
        if (!hand) return;
        const reach = SIZE[weapon][2] / 2;
        mesh.position.set(
          hand.x - Math.sin(hand.yaw) * reach,
          hand.y,
          hand.z - Math.cos(hand.yaw) * reach,
        );
        mesh.rotation.y = hand.yaw;
      });
    },
    shot(from, to, weapon) {
      if (weapon === 'baton') return;
      const a = new Vector3(from.x, from.y, from.z);
      const b = new Vector3(to.x, to.y, to.z);
      flash.position.copyFrom(a);
      Vector3.LerpToRef(a, b, 0.5, streak.position);
      streak.scaling.z = Vector3.Distance(a, b);
      streak.lookAt(b);
      shotS = SHOT_S;
      flash.setEnabled(true);
      streak.setEnabled(true);
    },
    update(dt) {
      if (shotS <= 0 || (shotS -= dt) > 0) return;
      flash.setEnabled(false);
      streak.setEnabled(false);
    },
    dispose() {
      for (const mesh of [...held, flash, streak]) mesh.dispose();
      for (const material of Object.values(materials)) material.dispose();
    },
  };
}
