// Altitude-first RTS camera of the city builder (B0b): the primary axis is height above the
// ground, the tilt follows a smooth curve of that height, and a floor of 5 m above the terrain
// and buildings under the camera keeps it out of roofs (heightfield.json).

export const TARGET_LIFT_M = 1;
/** Hard lower bound (owner decision 2026-12-19: do not go below the 20 m Street level). */
export const ALTITUDE_MIN_M = 20;
export const ALTITUDE_MAX_M = 3000;
export const START_ALTITUDE_M = 450;
export const ROOF_CLEARANCE_M = 5;
export const ALTITUDE_ZOOM_STEP = 1.18;
export const BOOKMARK_FADE_S = 0.4;

/** Tilt from vertical: 0 is straight down, 1.3 rad (~74.5 deg) almost street level. */
export const TILT_MIN_RAD = 0.15;
export const TILT_MAX_RAD = 1.3;
/** Low-height curve target (~70 deg from vertical) and where it becomes near-vertical. */
export const LOW_TILT_RAD = (70 * Math.PI) / 180;
export const LOW_TILT_MAX_ALTITUDE_M = 30;
export const HIGH_TILT_ALTITUDE_M = 800;

export type BookmarkId = 'map' | 'district' | 'quarter' | 'street';

export interface Bookmark {
  id: BookmarkId;
  /** Function key of the level. */
  key: 'F1' | 'F2' | 'F3' | 'F4';
  label: string;
  altitudeM: number;
}

export const BOOKMARKS: readonly Bookmark[] = [
  { id: 'map', key: 'F1', label: 'Карта', altitudeM: 1500 },
  { id: 'district', key: 'F2', label: 'Район', altitudeM: 400 },
  { id: 'quarter', key: 'F3', label: 'Квартал', altitudeM: 120 },
  { id: 'street', key: 'F4', label: 'Вулиця', altitudeM: 20 },
];

export function bookmarkById(id: BookmarkId): Bookmark {
  return BOOKMARKS.find(b => b.id === id) ?? BOOKMARKS[0]!;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampAltitude(altitudeM: number): number {
  return clamp(altitudeM, ALTITUDE_MIN_M, ALTITUDE_MAX_M);
}

export function clampTilt(tiltRad: number): number {
  return clamp(tiltRad, TILT_MIN_RAD, TILT_MAX_RAD);
}

/**
 * Tilt of the automatic curve: near vertical above 800 m, falling smoothly to ~70 deg from
 * vertical at 15-30 m. Monotonic on log-height; manual drag adds an offset to this curve.
 */
export function tiltForAltitude(altitudeM: number): number {
  const altitude = Math.max(1, altitudeM);
  if (altitude >= HIGH_TILT_ALTITUDE_M) return TILT_MIN_RAD;
  if (altitude <= LOW_TILT_MAX_ALTITUDE_M) return LOW_TILT_RAD;
  const t =
    Math.log(altitude / LOW_TILT_MAX_ALTITUDE_M) /
    Math.log(HIGH_TILT_ALTITUDE_M / LOW_TILT_MAX_ALTITUDE_M);
  const eased = t * t * (3 - 2 * t);
  return LOW_TILT_RAD + (TILT_MIN_RAD - LOW_TILT_RAD) * eased;
}

/** One wheel notch: `+1` (wheel down) raises the camera, `-1` (wheel up) lowers it. */
export function zoomedAltitude(currentAltitudeM: number, notches: number): number {
  return clampAltitude(currentAltitudeM * ALTITUDE_ZOOM_STEP ** notches);
}

export function easedAltitude(
  fromM: number,
  toM: number,
  elapsedS: number,
  durationS = BOOKMARK_FADE_S,
): number {
  const t = durationS <= 0 ? 1 : clamp(elapsedS / durationS, 0, 1);
  const eased = t * t * (3 - 2 * t);
  return fromM + (toM - fromM) * eased;
}

export interface ClearanceQuery {
  /** Height above the target ground the controls ask for. */
  requestedM: number;
  targetX: number;
  targetZ: number;
  targetGroundM: number;
  /** Yaw around the target, radians. */
  alpha: number;
  /** Manual tilt offset added to the automatic curve, radians. */
  tiltOffset: number;
  /** Highest terrain or building top at world (x, z), metres. */
  topAt(x: number, z: number): number;
}

/**
 * Effective altitude: at least the requested (already clamped) one, raised until the camera
 * stands at least ROOF_CLEARANCE_M above the terrain/building top under its own position.
 * The position moves horizontally with altitude, so the bound is solved by monotone iteration.
 */
export function resolveAltitude(q: ClearanceQuery): number {
  let altitude = clampAltitude(q.requestedM);
  for (let i = 0; i < 8; i++) {
    const beta = clampTilt(tiltForAltitude(altitude) + q.tiltOffset);
    const horizontal = Math.max(0, altitude - TARGET_LIFT_M) * Math.tan(beta);
    const camX = q.targetX + Math.cos(q.alpha) * horizontal;
    const camZ = q.targetZ + Math.sin(q.alpha) * horizontal;
    const needed = q.topAt(camX, camZ) + ROOF_CLEARANCE_M - q.targetGroundM;
    if (needed <= altitude) break;
    altitude = Math.min(ALTITUDE_MAX_M, needed);
  }
  return altitude;
}
