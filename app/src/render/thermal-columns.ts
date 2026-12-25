// What shows a thermal to a pilot: a faint column of light with rings rising in it.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import {
  THERMAL_CEILING_M,
  THERMAL_LIFT_MPS,
  THERMAL_RADIUS_M,
  type Thermal,
} from '../drive/thermals';

const RINGS = 4;

export interface ThermalColumns {
  show(thermals: readonly Thermal[], groundAt: (x: number, z: number) => number, dt: number): void;
  hide(): void;
  dispose(): void;
}

export function createThermalColumns(scene: Scene): ThermalColumns {
  const glow = (name: string, alpha: number): StandardMaterial => {
    const material = new StandardMaterial(name, scene);
    material.diffuseColor = new Color3(1, 0.7, 0.05);
    material.specularColor = Color3.Black();
    // Glows on its own, so the side away from the sun is as yellow as the other.
    material.emissiveColor = new Color3(0.8, 0.5, 0);
    material.alpha = alpha;
    material.backFaceCulling = false;
    material.fogEnabled = false;
    return material;
  };
  const columnLook = glow('thermal-column', 0.22);
  const ringLook = glow('thermal-ring', 0.95);
  const column = CreateCylinder(
    'thermal-column',
    { diameter: THERMAL_RADIUS_M * 2, height: THERMAL_CEILING_M, tessellation: 24, cap: 0 },
    scene,
  );
  const ring = CreateTorus(
    'thermal-ring',
    { diameter: THERMAL_RADIUS_M * 1.6, thickness: 2.4, tessellation: 32 },
    scene,
  );
  column.material = columnLook;
  ring.material = ringLook;
  const columns: Mesh[] = [column];
  const rings: Mesh[] = [ring];
  for (const mesh of [column, ring]) {
    mesh.isPickable = false;
    mesh.setEnabled(false);
  }
  const copy = (list: Mesh[], index: number): Mesh => {
    while (list.length <= index) list.push(list[0]!.clone(`${list[0]!.name}-${list.length}`));
    return list[index]!;
  };
  let risen = 0;

  const hide = (): void => {
    for (const mesh of [...columns, ...rings]) mesh.setEnabled(false);
  };

  return {
    show(thermals, groundAt, dt) {
      risen = (risen + (dt * THERMAL_LIFT_MPS * 3) / THERMAL_CEILING_M) % (1 / RINGS);
      hide();
      thermals.forEach((thermal, i) => {
        const ground = groundAt(thermal.x, thermal.z);
        const body = copy(columns, i);
        body.position.set(thermal.x, ground + THERMAL_CEILING_M / 2, thermal.z);
        body.setEnabled(true);
        for (let k = 0; k < RINGS; k++) {
          const circle = copy(rings, i * RINGS + k);
          circle.position.set(
            thermal.x,
            ground + (k / RINGS + risen) * THERMAL_CEILING_M,
            thermal.z,
          );
          circle.setEnabled(true);
        }
      });
    },
    hide,
    dispose() {
      for (const mesh of [...columns, ...rings]) mesh.dispose();
      columnLook.dispose();
      ringLook.dispose();
    },
  };
}
