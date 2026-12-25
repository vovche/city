// Where a player is, as 32 bytes: goes straight to the friends or through the room, 20 or 10 times
// a second. The format may change with every PROTOCOL_VERSION; replays have one of their own.

export const MOTION_BYTES = 32;
/** The order is the format: new ones go to the end. */
export const MOTION_MODES = ['foot', 'car', 'heli', 'rider', 'boat', 'glider', 'bike'] as const;
export type MotionMode = (typeof MOTION_MODES)[number];

/** Bits of `flags`. */
export const MOTION_FLAG = {
  AIR: 1,
  FALLEN: 2,
  WRECKED: 4,
  BRAKE: 8,
  HORN: 16,
  INSIDE: 32,
} as const;

const POSITION_STEP_M = 0.02;
const SPEED_STEP_MPS = 0.01;
const TURN = Math.PI * 2;
const EXTRAS = 4;

export interface Motion {
  mode: MotionMode;
  flags: number;
  /** Counts up and wraps at 65536. */
  seq: number;
  /** Time of the room, ms; wraps with 32 bits. */
  time: number;
  x: number;
  y: number;
  z: number;
  /** rad */
  yaw: number;
  /** m/s */
  vx: number;
  vy: number;
  vz: number;
  /** Four values −1…1 whose meaning depends on the mode: steering, slide, tilt. */
  extra: [number, number, number, number];
}

const clamp = (value: number, limit: number): number =>
  Number.isFinite(value) ? Math.max(-limit, Math.min(limit, Math.round(value))) : 0;

export function encodeMotion(motion: Motion): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(MOTION_BYTES);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, MOTION_MODES.indexOf(motion.mode));
  view.setUint8(1, motion.flags);
  view.setUint16(2, motion.seq & 0xffff);
  view.setUint32(4, motion.time >>> 0);
  [motion.x, motion.y, motion.z].forEach((v, i) =>
    view.setInt32(8 + i * 4, clamp(v / POSITION_STEP_M, 0x7fffffff)),
  );
  const turn = (((motion.yaw % TURN) + TURN) % TURN) / TURN;
  view.setUint16(20, Math.round((Number.isFinite(turn) ? turn : 0) * 65536) & 0xffff);
  [motion.vx, motion.vy, motion.vz].forEach((v, i) =>
    view.setInt16(22 + i * 2, clamp(v / SPEED_STEP_MPS, 32767)),
  );
  for (let i = 0; i < EXTRAS; i++) view.setInt8(28 + i, clamp(motion.extra[i]! * 127, 127));
  return bytes;
}

/** Null for anything that is not a whole packet of a known mode. */
export function decodeMotion(bytes: Uint8Array): Motion | null {
  if (bytes.byteLength !== MOTION_BYTES) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const mode = MOTION_MODES[view.getUint8(0)];
  if (!mode) return null;
  const position = (i: number): number => view.getInt32(8 + i * 4) * POSITION_STEP_M;
  const speed = (i: number): number => view.getInt16(22 + i * 2) * SPEED_STEP_MPS;
  const extra = (i: number): number => Math.max(-1, view.getInt8(28 + i) / 127);
  return {
    mode,
    flags: view.getUint8(1),
    seq: view.getUint16(2),
    time: view.getUint32(4),
    x: position(0),
    y: position(1),
    z: position(2),
    yaw: (view.getUint16(20) / 65536) * TURN,
    vx: speed(0),
    vy: speed(1),
    vz: speed(2),
    extra: [extra(0), extra(1), extra(2), extra(3)],
  };
}

/** True when `seq` is newer than `last`, also over the wrap. */
export const isNewer = (seq: number, last: number): boolean =>
  seq !== last && ((seq - last) & 0xffff) < 0x8000;
