// One police car on screen: a white licensed car with a blue band and two flashing lamps.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { CarFleet } from '../drive/car-fleet';
import { carModelForFleet, type CarModelSpec } from '../traffic/car-catalog';

/** White in CAR_PAINTS. */
const PAINT = 0;
const FLASH_HZ = 3;
/** Lamps above the roof and the band on the sides, m. */
const ROOF_M = 0.1;
const BAND = { height: 0.16, up: 0.75 };

export interface PoliceCar {
  readonly mesh: Mesh;
  /** Flashes the lamps; `timeS` is any running clock. */
  flash(timeS: number): void;
  dispose(): void;
}

/** Null until the car models are there. */
export function createPoliceCar(
  scene: Scene,
  fleet: CarFleet,
  models: readonly CarModelSpec[],
  style: 'police' | 'ambulance' = 'police',
): PoliceCar | null {
  const ambulance = style === 'ambulance';
  const kind = ambulance ? 'van' : 'sedan';
  const spec = carModelForFleet(models, kind, PAINT);
  if (!spec) return null;
  const colour = (name: string, r: number, g: number, b: number): StandardMaterial => {
    const found = scene.getMaterialByName(`police/${name}`) as StandardMaterial | null;
    if (found) return found;
    const material = new StandardMaterial(`police/${name}`, scene);
    material.diffuseColor = new Color3(r, g, b);
    material.emissiveColor = new Color3(r * 0.6, g * 0.6, b * 0.6);
    material.specularColor = Color3.Black();
    return material;
  };
  const blue = ambulance ? colour('red', 0.85, 0.1, 0.08) : colour('blue', 0.1, 0.25, 0.85);
  const light = ambulance ? colour('amber', 1, 0.6, 0.15) : colour('light', 0.35, 0.8, 1);
  const mesh = fleet.createMesh(kind, PAINT, spec.id);
  const box = (width: number, height: number, depth: number, x: number, y: number): Mesh => {
    const part = CreateBox('police/part', { width, height, depth }, scene);
    part.parent = mesh;
    part.position.set(x, y, 0.1);
    part.isPickable = false;
    return part;
  };
  const half = spec.width / 2;
  const bands = [-1, 1].map(side =>
    box(0.03, BAND.height, spec.length * 0.62, side * half, BAND.up),
  );
  const lamps = [-1, 1].map(side => box(0.42, 0.14, 0.28, side * 0.24, spec.height + ROOF_M));
  for (const band of bands) band.material = blue;
  lamps[0]!.material = blue;
  lamps[1]!.material = light;
  return {
    mesh,
    flash(timeS) {
      const on = Math.floor(timeS * FLASH_HZ * 2) % 2;
      lamps.forEach((lamp, i) => void (lamp.visibility = i === on ? 1 : 0.35));
    },
    dispose() {
      for (const part of [...bands, ...lamps]) part.dispose();
      mesh.dispose();
    },
  };
}
