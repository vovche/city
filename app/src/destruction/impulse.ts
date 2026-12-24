// Momentum of cars that hit each other: plain rigid bodies on the ground plane. Pure numbers.
import type { GroundBox } from '../drive/city-collision';
import type { BoxContact } from './box-contact';

/** Speed the cars part with, share of the closing speed. */
const BOUNCE = 0.18;
/** Bodywork grips: part of the sideways motion is carried over at the contact. */
const GRIP = 0.35;
/** Kilograms of a car per square metre of its footprint. */
const MASS_PER_M2 = 175;
/** Longer bodies are buses: heavy for their size. */
const BUS_LENGTH_M = 8;
const BUS_MASS_FACTOR = 2;

export interface CrashBody {
  x: number;
  z: number;
  /** m/s */
  vx: number;
  vz: number;
  /** Turn rate, rad/s, + = to the left. */
  spin: number;
  /** 1/kg; 0 cannot be moved. */
  invMass: number;
  /** 1/(kg·m²) */
  invInertia: number;
}

export const carMass = (length: number, width: number): number =>
  MASS_PER_M2 * length * width * (length > BUS_LENGTH_M ? BUS_MASS_FACTOR : 1);

/** Where on the bodywork a place in the world is, in car axes: x to the right, −z ahead, m. */
export function onBody(box: Readonly<GroundBox>, x: number, z: number): { x: number; z: number } {
  const dx = x - box.cx;
  const dz = z - box.cz;
  return { x: dx * box.vx + dz * box.vz, z: -(dx * box.ux + dz * box.uz) };
}

export function setMass(body: CrashBody, mass: number, length: number, width: number): void {
  body.invMass = 1 / mass;
  body.invInertia = 12 / (mass * (length * length + width * width));
}

/** Closing speed of the two bodies at the contact along its normal, m/s; > 0 = into each other. */
export function closingSpeed(a: CrashBody, b: CrashBody, c: BoxContact): number {
  const ax = a.vx + a.spin * (c.z - a.z);
  const az = a.vz - a.spin * (c.x - a.x);
  const bx = b.vx + b.spin * (c.z - b.z);
  const bz = b.vz - b.spin * (c.x - b.x);
  return -((ax - bx) * c.nx + (az - bz) * c.nz);
}

function push(body: CrashBody, c: BoxContact, px: number, pz: number): void {
  body.vx += px * body.invMass;
  body.vz += pz * body.invMass;
  // Right-handed, y up: torque about y of a push p at arm r is r.z·p.x − r.x·p.z.
  body.spin += ((c.z - body.z) * px - (c.x - body.x) * pz) * body.invInertia;
}

/** Share of an impulse along (dx, dz) at the contact that turns into speed there, 1/kg. */
function softness(body: CrashBody, c: BoxContact, dx: number, dz: number): number {
  const arm = (c.z - body.z) * dx - (c.x - body.x) * dz;
  return body.invMass + arm * arm * body.invInertia;
}

/** Exchanges momentum at the contact. Returns the closing speed it stopped, 0 when parting. */
export function exchangeMomentum(a: CrashBody, b: CrashBody, c: BoxContact): number {
  const closing = closingSpeed(a, b, c);
  if (closing <= 0) return 0;
  const along = softness(a, c, c.nx, c.nz) + softness(b, c, c.nx, c.nz);
  if (along === 0) return 0;
  const impulse = ((1 + BOUNCE) * closing) / along;
  push(a, c, c.nx * impulse, c.nz * impulse);
  push(b, c, -c.nx * impulse, -c.nz * impulse);

  const tx = -c.nz;
  const tz = c.nx;
  const rubbing =
    (a.vx - b.vx + a.spin * (c.z - a.z) - b.spin * (c.z - b.z)) * tx +
    (a.vz - b.vz - a.spin * (c.x - a.x) + b.spin * (c.x - b.x)) * tz;
  const across = softness(a, c, tx, tz) + softness(b, c, tx, tz);
  const limit = GRIP * impulse;
  const drag = Math.min(Math.max(-rubbing / across, -limit), limit);
  push(a, c, tx * drag, tz * drag);
  push(b, c, -tx * drag, -tz * drag);
  return closing;
}
