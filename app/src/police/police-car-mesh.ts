// One police car on screen: a white licensed car with a blue band and two flashing lamps.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { carRenderer } from '../traffic/car-renderer';
import { lightbarZ } from './lightbar';
import type { CarFleet } from '../drive/car-fleet';
import { carModelForFleet, findCarSpec, type CarModelSpec } from '../traffic/car-catalog';

/** White in CAR_PAINTS. */
const PAINT = 0;
const FLASH_HZ = 3;
/** Lamps above the roof and the band on the sides, m. */
const ROOF_M = 0.085;
export const PATROL_MODELS = ['police-duster', 'police-corolla'] as const;
const BAND = { height: 0.16, up: 0.75 };

export interface PoliceCar {
  readonly mesh: Mesh;
  readonly spec: CarModelSpec;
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
  preferred: string = PATROL_MODELS[0],
): PoliceCar | null {
  const ambulance = style === 'ambulance';
  const spec = ambulance
    ? carModelForFleet(models, 'van', PAINT)
    : (findCarSpec(models, preferred) ??
      PATROL_MODELS.map(id => findCarSpec(models, id)).find(Boolean) ??
      carModelForFleet(models, 'sedan', PAINT));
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
  const light = ambulance ? colour('amber', 1, 0.6, 0.15) : colour('light', 0.12, 0.46, 1);
  const mesh = fleet.createMesh(spec.kind, PAINT, spec.id);
  const box = (
    width: number,
    height: number,
    depth: number,
    x: number,
    y: number,
    z = 0.1,
  ): Mesh => {
    const part = CreateBox('police/part', { width, height, depth }, scene);
    part.parent = mesh;
    part.position.set(x, y, z);
    part.isPickable = false;
    return part;
  };
  const half = spec.width / 2;
  const bands =
    spec.role === 'police'
      ? []
      : [-1, 1].map(side => box(0.03, BAND.height, spec.length * 0.62, side * half, BAND.up));
  for (const band of bands) band.material = blue;
  const barZ = lightbarZ(spec.id);
  // On page cars the worker already fitted the housing. Only the flashing LEDs move.
  const fitted = spec.role === 'police' && carRenderer(scene).hollowBodies;
  if (!fitted) {
    const base = box(1.08, 0.045, 0.29, 0, spec.height + 0.025, barZ);
    base.material = colour('lightbar-base', 0.027, 0.034, 0.046);
    bands.push(base);
  }
  const lamps = [-1, 1].map(side =>
    fitted
      ? box(0.448, 0.048, 0.256, side * 0.3, spec.height + 0.081, barZ)
      : box(0.48, 0.095, 0.26, side * 0.27, spec.height + ROOF_M, barZ),
  );
  lamps[0]!.material = ambulance ? blue : colour('lightbar-red', 1, 0.045, 0.06);
  lamps[1]!.material = light;
  const parts = [...bands, ...lamps];
  return {
    mesh,
    spec,
    flash(timeS) {
      const on = Math.floor(timeS * FLASH_HZ * 2) % 2;
      lamps.forEach((lamp, i) => void (lamp.visibility = i === on ? 1 : 0.35));
    },
    dispose() {
      for (const part of parts) part.dispose();
      mesh.dispose();
    },
  };
}
