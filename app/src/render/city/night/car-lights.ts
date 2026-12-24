// Lights of the cars that drive: beams for the lamp map and halos for the glow layer. Pure.
import { BEAM_FLOATS, MOST_BEAMS } from '../../light/lamp-map';
import { MOST_MOVING } from './glow-layer';
import { HALO, HALO_FLOATS } from './town-lights';

export interface LitCar {
  x: number;
  y: number;
  z: number;
  /** 0 looks to -z. */
  yaw: number;
  length: number;
  width: number;
}

/** Light of a car against that of the player's own beam. */
const BEAM_STRENGTH = 0.9;
/** Height of the lamps above the road, m, and how far apart they sit, share of the width. */
const LAMP_UP_M = 0.64;
const TAIL_UP_M = 0.72;
const APART = 0.36;
const FRONT = { radius: 1, colour: [1, 0.93, 0.8] } as const;
const REAR = { radius: 0.55, colour: [0.95, 0.07, 0.04] } as const;
/** A lamp is seen from this side only: cosine at which it appears and at which it is full. */
const SEEN = { from: 0.05, full: 0.45 } as const;

export interface CarLights {
  readonly beams: Float32Array;
  readonly halos: Float32Array;
  beamCount: number;
  haloCount: number;
  begin(eye: { x: number; z: number }): void;
  /** `beam` false: only its halos, somebody else draws its light on the road. */
  add(car: Readonly<LitCar>, beam: boolean): void;
  /** Keeps the beams of the nearest cars. */
  end(): void;
}

export function createCarLights(): CarLights {
  const beams = new Float32Array(MOST_BEAMS * BEAM_FLOATS);
  const halos = new Float32Array(MOST_MOVING * HALO_FLOATS);
  const distances = new Float64Array(MOST_BEAMS);
  let eyeX = 0;
  let eyeZ = 0;

  function addBeam({ x, z, yaw, length }: Readonly<LitCar>): void {
    const distance = Math.hypot(x - eyeX, z - eyeZ);
    let slot = lights.beamCount;
    if (slot === MOST_BEAMS) {
      slot = 0;
      for (let i = 1; i < MOST_BEAMS; i++) if (distances[i]! > distances[slot]!) slot = i;
      if (distances[slot]! <= distance) return;
    } else lights.beamCount++;
    distances[slot] = distance;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const at = slot * BEAM_FLOATS;
    beams[at] = x + (fx * length) / 2;
    beams[at + 1] = z + (fz * length) / 2;
    beams[at + 2] = fx;
    beams[at + 3] = fz;
    beams[at + 4] = BEAM_STRENGTH;
  }

  function addHalos(car: Readonly<LitCar>, end: 1 | -1): void {
    const { radius, colour } = end === 1 ? FRONT : REAR;
    const fx = -Math.sin(car.yaw);
    const fz = -Math.cos(car.yaw);
    const x = car.x + (fx * end * car.length) / 2;
    const z = car.z + (fz * end * car.length) / 2;
    const away = Math.hypot(eyeX - x, eyeZ - z) || 1;
    const facing = (((eyeX - x) * fx + (eyeZ - z) * fz) * end) / away;
    const seen = Math.min((facing - SEEN.from) / (SEEN.full - SEEN.from), 1);
    if (seen <= 0) return;
    for (const side of [-1, 1]) {
      if (lights.haloCount === MOST_MOVING) return;
      const at = lights.haloCount++ * HALO_FLOATS;
      halos[at] = x - fz * side * car.width * APART;
      halos[at + 1] = car.y + (end === 1 ? LAMP_UP_M : TAIL_UP_M);
      halos[at + 2] = z + fx * side * car.width * APART;
      halos[at + 3] = radius;
      for (let k = 0; k < 3; k++) halos[at + 4 + k] = colour[k]! * seen;
      halos[at + 7] = HALO.plain;
    }
  }

  const lights: CarLights = {
    beams,
    halos,
    beamCount: 0,
    haloCount: 0,
    begin({ x, z }) {
      eyeX = x;
      eyeZ = z;
      lights.beamCount = lights.haloCount = 0;
    },
    add(car, beam) {
      if (beam) addBeam(car);
      addHalos(car, 1);
      addHalos(car, -1);
    },
    end() {},
  };
  return lights;
}
