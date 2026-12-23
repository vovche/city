// Pure shaping for the touch fly stick: raw stick axes in (-1..1 per axis), flight axes out.
// The mapping lives apart from the camera and the DOM so unit tests can drive the exact
// production boundary the app feeds every frame in fly mode.

/** Flight axes after shaping: forward/right follow the view, up is world vertical, all -1..1. */
export interface FlyMoveInput {
  forward: number;
  right: number;
  up: number;
  boost: boolean;
}

/** Shaped stick vector before the vertical/boost buttons are mixed in. */
export interface FlyStickVector {
  forward: number;
  right: number;
}

/** Below this fraction of full deflection the stick reads as centred, so a resting thumb hovers. */
export const FLY_STICK_DEAD_ZONE = 0.15;

/** City touch speed without boost: slow enough to nose around single buildings, km/h in m/s. */
export const CITY_TOUCH_FLY_SPEED_MPS = 40 / 3.6;
/** Held boost multiplies the touch speed back up to the desktop cruise speed (40 x 5 = 200 km/h). */
export const CITY_TOUCH_FLY_BOOST_FACTOR = 5;

/**
 * Dead zone, then a smoothstep curve over the remaining travel: gentle near the centre for
 * fine hovering, near-linear mid-stick, and exactly full deflection at the rim. Diagonal
 * deflection keeps its direction and never exceeds magnitude 1.
 */
export function shapeFlyStick(x: number, y: number): FlyStickVector {
  const magnitude = Math.hypot(x, y);
  if (!Number.isFinite(magnitude) || magnitude <= FLY_STICK_DEAD_ZONE) {
    return { forward: 0, right: 0 };
  }
  const clamped = Math.min(magnitude, 1);
  const t = (clamped - FLY_STICK_DEAD_ZONE) / (1 - FLY_STICK_DEAD_ZONE);
  const shaped = t * t * (3 - 2 * t);
  const scale = shaped / magnitude;
  return { forward: y * scale, right: x * scale };
}

/** Touch flight speed in m/s: the cruise speed, or boosted while the boost control is held. */
export function flyTouchSpeedMps(baseMps: number, boostFactor: number, boost: boolean): number {
  return baseMps * (boost ? boostFactor : 1);
}
