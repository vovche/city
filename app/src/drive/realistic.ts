// The figures of a car turned into what the dynamics step needs, worked out once per model. Pure.
import type { CarKind } from '../traffic/car-model';
import { CAR_SPECS, KIND_SPECS, type CarSpec, type DriveLayout } from './car-specs';

/** 'real': by the figures of each model; 'arcade': one forgiving car for all. */
export type PhysicsChoice = 'real' | 'arcade';

export interface RealCar {
  mass: number;
  /** Radius of the path of the car's middle at full lock, m. */
  radius: number;
  /** Sideways acceleration the tyres hold, m/s². */
  lateral: number;
  /** Pull from standstill, m/s²; it fades linearly towards `top`. */
  pull: number;
  /** m/s */
  top: number;
  /** Most the driven wheels can put down on dry asphalt, m/s². */
  wheels: number;
  /** m/s² */
  brake: number;
  /** Share of the brake and of the grip left to this weight on slippery ground. */
  slick: number;
  /** Slowing with the pedals released, m/s². */
  coast: number;
  drive: DriveLayout;
}

const G = 9.81;
const WHEELS_G: Record<DriveLayout, number> = { fwd: 0.55, rwd: 0.62, awd: 1.1 };
/** Engine braking and rolling; an electric car also recovers energy. */
const COAST_MPS2 = 0.5;
const REGEN_MPS2 = 1.3;
/** A heavier car is a little harder to stop and to hold on ice. */
const SLICK_MASS_KG = 1300;
const SLICK_EXPONENT = 0.15;

/** The rear axle turns round one centre with the outer front wheel on the turning circle. */
export function pathRadius({ circle, wheelbase, track }: CarSpec): number {
  const rear = Math.sqrt((circle / 2) ** 2 - wheelbase ** 2) - track / 2;
  return Math.hypot(rear, wheelbase / 2);
}

export function realFrom(spec: CarSpec): RealCar {
  const top = spec.top / 3.6;
  const [to, seconds] = spec.sprint;
  const hundred = 100 / 3.6;
  return {
    mass: spec.mass,
    radius: pathRadius(spec),
    lateral: spec.grip * G,
    // Exact answer of dv/dt = pull (1 − v / top).
    pull: (-top * Math.log(1 - to / 3.6 / top)) / seconds,
    top,
    wheels: WHEELS_G[spec.drive] * G,
    brake: hundred ** 2 / (2 * spec.braking),
    slick: Math.min(1.1, Math.max(0.8, (SLICK_MASS_KG / spec.mass) ** SLICK_EXPONENT)),
    coast: spec.electric ? REGEN_MPS2 : COAST_MPS2,
    drive: spec.drive,
  };
}

const table = <K extends string>(specs: Readonly<Record<K, CarSpec>>): Record<K, RealCar> =>
  Object.fromEntries(
    Object.entries<CarSpec>(specs).map(([id, spec]) => [id, realFrom(spec)]),
  ) as Record<K, RealCar>;

const MODELS: Readonly<Record<string, RealCar>> = table(CAR_SPECS);
const KINDS = table(KIND_SPECS);

/** The same object for the same car: it may be asked for every frame. */
export const realCarOf = (model: string | undefined, kind: CarKind): RealCar =>
  (model ? MODELS[model.replace(/^hero\//, '')] : undefined) ?? KINDS[kind];
