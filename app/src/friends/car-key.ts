// Pure shared helpers for naming cars across the room wire, placing seats, and picking a free seat.
// No Babylon imports so unit tests and server-adjacent logic can reuse them directly.

export const CYBER_WIRE = 'hero-cybertruck';
export const CYBER_MODEL = 'hero/cybertruck';

export type CarSource = 'free' | 'runtime' | 'parked' | 'traffic';

export interface CarPose3 {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface CarDims {
  length: number;
  width: number;
}

/** Encodes a local car model id for the room protocol (`/` is forbidden on the wire). */
export function encodeCarModel(model: string | undefined): string {
  if (model === CYBER_MODEL) return CYBER_WIRE;
  return model ?? '';
}

/** Decodes a wire car model id back to the local car library id. */
export function decodeCarModel(model: string): string {
  if (model === CYBER_WIRE) return CYBER_MODEL;
  return model;
}

/** Canonical room key for a static parked car rounded to whole metres. */
export function parkedKey(x: number, z: number): string {
  return `parked:${x.toFixed(0)},${z.toFixed(0)}`;
}

/**
 * Picks the wire car key to send on `drive`, or `null` so the server assigns `room:N`
 * (preventing collisions between players' local `'start'` or `'traffic:...'` ids).
 */
export function wireDriveKey(
  source: CarSource,
  localKey: string,
  sharedKey?: string,
): string | null {
  if (source === 'parked') return localKey.startsWith('parked:') ? localKey : null;
  if (source === 'runtime')
    return (
      sharedKey ??
      (localKey.startsWith('parked:') || localKey.startsWith('room:') ? localKey : null)
    );
  return null;
}

/** Passenger seat offset in the car's local frame (forward `-z`, right `+x`, driver `-x`). */
export function seatLocalOffset(
  place: number,
  length: number,
  width: number,
): { x: number; y: number; z: number } {
  switch (place) {
    case 1:
      return { x: width * 0.24, y: 0.48, z: -length * 0.04 };
    case 2:
      return { x: -width * 0.24, y: 0.48, z: length * 0.18 };
    default:
      return { x: width * 0.24, y: 0.48, z: length * 0.18 };
  }
}

/** Transforms a passenger seat offset into world coordinates using the repo's yaw convention. */
export function seatWorldPose(car: CarPose3, place: number, dims: CarDims): CarPose3 {
  const local = seatLocalOffset(place, dims.length, dims.width);
  const sin = Math.sin(car.yaw);
  const cos = Math.cos(car.yaw);
  return {
    x: car.x + local.x * cos + local.z * sin,
    y: car.y + local.y,
    z: car.z - local.x * sin + local.z * cos,
    yaw: car.yaw,
  };
}

/** First unoccupied passenger seat in `1..maxSeats` for a driver, or `null` if full. */
export function freeSeat(
  players: Iterable<{ seat: { driver: number; place: number } | null }>,
  driverId: number,
  maxSeats = 3,
): number | null {
  const taken = new Set<number>();
  for (const player of players) {
    if (player.seat?.driver === driverId) taken.add(player.seat.place);
  }
  for (let place = 1; place <= maxSeats; place++) {
    if (!taken.has(place)) return place;
  }
  return null;
}

/** Two-seat microcars that only offer the front passenger place. */
export function compactCar(model?: string): boolean {
  if (!model) return false;
  const bare = model.startsWith('hero/') ? model.slice(5) : model;
  return bare === 'smart' || bare === 'microlino';
}
