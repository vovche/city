// Draws many cars of one licensed model. Traffic and parked cars only say where the cars are and
// what they do; how they look (level of detail, wheels, lamps, dents, the shadow under the body)
// is the renderer's business.
import type { Scene } from '@babylonjs/core/scene';
import { writeCarMatrix, type CarTransform } from '../drive/car-ground';
import type { CarModelSpec } from './car-catalog';
import { CAR_FLOATS, DENT_OFFSET, LOOK_OFFSET, packLamps, packPaint } from './car-instances';
import type { CarLibrary } from './car-library';
import { BUS_LACQUERS, CAR_LACQUERS } from './car-model';
import { carRenderer } from './car-renderer';

/** One car for one frame. Optional fields default to a standing, undamaged car. */
export interface CarInstance extends CarTransform {
  /** Rolled wheel angle, rad. */
  wheelSpin?: number;
  /** Front wheel angle, rad, + = left. */
  wheelSteer?: number;
  /** Brake lamps, 0…1. */
  brake?: number;
  /** Indicator: −1 left, 1 right, 0 off (the caller blinks it). */
  signal?: number;
  /** 0 = new, 1 = wrecked. */
  damage?: number;
  /** Middle of the last blow in car axes, m; without it a front corner is hit. */
  dentX?: number;
  dentZ?: number;
  /** Index in CAR_LACQUERS (buses have their own); without it the colour of the original model. */
  paint?: number;
  /** Tells this car from others with the same paint: its dust, its plate, its creases. */
  seed?: number;
  /** Headlamps and tail lamps after dusk; a car with rolling wheels has them on. */
  lights?: boolean;
}

export interface CarBatch {
  readonly spec: CarModelSpec;
  /** Starts a new list of cars seen from `eye`; the old one stays on screen until `end`. */
  begin(eye: { x: number; y: number; z: number }): void;
  /** Values are copied: the caller may reuse the object. */
  add(car: Readonly<CarInstance>): void;
  /** Shows the list. Cars above `capacity` are dropped. */
  end(): void;
  dispose(): void;
}

const DEFAULT_PAINT = [0.62, 0.64, 0.66] as const;
/** Seeds stay small: the shaders put them into sines. */
const SEEDS = 97;
const FULL_TURN = Math.PI * 2;

/** The lacquer of a paint slot, wrapped into the palette of cars or buses. */
export function lacquerOf(
  paint: number,
  role: CarModelSpec['role'] = 'car',
): readonly [number, number, number] {
  const palette = role === 'bus' ? BUS_LACQUERS : CAR_LACQUERS;
  const count = palette.length;
  return palette[((paint % count) + count) % count]!;
}

/** Null when the library has no such model. */
export function createCarBatch(
  scene: Scene,
  library: CarLibrary,
  id: string,
  name: string,
  capacity: number,
): CarBatch | null {
  const renderer = carRenderer(scene);
  const list = renderer.open(library, id, name, capacity);
  if (!list) return null;
  const { spec } = list;
  const ownPaint = packPaint(spec.paint ?? DEFAULT_PAINT);
  let next: Float32Array = new Float32Array(list.data.length);
  let used = 0;
  return {
    spec,
    begin(eye) {
      list.eye.x = eye.x;
      list.eye.y = eye.y;
      list.eye.z = eye.z;
      used = 0;
    },
    add(car) {
      const at = used * CAR_FLOATS;
      if (at + CAR_FLOATS > next.length) return;
      writeCarMatrix(next, used, car, true, CAR_FLOATS);
      const { wheelSpin, paint, damage = 0 } = car;
      next[at + LOOK_OFFSET] =
        paint === undefined ? ownPaint : packPaint(lacquerOf(paint, spec.role));
      next[at + LOOK_OFFSET + 1] = (wheelSpin ?? 0) % FULL_TURN;
      next[at + LOOK_OFFSET + 2] = car.wheelSteer ?? 0;
      const lights = car.lights ?? wheelSpin !== undefined;
      next[at + LOOK_OFFSET + 3] = packLamps(lights, car.brake ?? 0, car.signal ?? 0);
      next[at + DENT_OFFSET] = car.dentX ?? spec.width * 0.4;
      next[at + DENT_OFFSET + 1] = car.dentZ ?? spec.length * -0.44;
      next[at + DENT_OFFSET + 2] = damage;
      next[at + DENT_OFFSET + 3] = ((car.seed ?? paint ?? 0) % SEEDS) + 1;
      used++;
    },
    end() {
      [list.data, next] = [next, list.data];
      list.count = used;
    },
    dispose() {
      renderer.close(list);
    },
  };
}
