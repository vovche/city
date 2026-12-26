// Where things of the sky stand over a place at a moment. Angles in degrees; directions are world
// vectors (x east, y up, z south, as the map). Pure.
export type Direction = readonly [number, number, number];

export interface Observer {
  /** North. */
  lat: number;
  /** East. */
  lon: number;
}

export interface Equatorial {
  ra: number;
  dec: number;
}

export interface Horizontal {
  /** From north over east, 0..360. */
  azimuth: number;
  altitude: number;
}

export const RAD = Math.PI / 180;
const J2000_UNIX_MS = Date.UTC(2000, 0, 1, 12);
const DAY_MS = 86_400_000;

export const turn = (degrees: number): number => ((degrees % 360) + 360) % 360;

export const daysSinceJ2000 = (at: Date): number => (at.getTime() - J2000_UNIX_MS) / DAY_MS;

/** Local mean sidereal time as an angle. */
export const siderealTime = (at: Date, lon: number): number =>
  turn(280.46061837 + 360.98564736629 * daysSinceJ2000(at) + lon);

/** J2000 coordinates to those of the date: the yearly precession, good for a century. */
export function precess({ ra, dec }: Equatorial, at: Date): Equatorial {
  const years = daysSinceJ2000(at) / 365.25;
  const m = (46.124 / 3600) * years;
  const n = (20.043 / 3600) * years;
  return {
    ra: turn(ra + m + n * Math.sin(ra * RAD) * Math.tan(dec * RAD)),
    dec: dec + n * Math.cos(ra * RAD),
  };
}

export function toHorizontal(
  { ra, dec }: Equatorial,
  { lat, lon }: Observer,
  at: Date,
): Horizontal {
  const hour = (siderealTime(at, lon) - ra) * RAD;
  const [d, l] = [dec * RAD, lat * RAD];
  const up = Math.sin(d) * Math.sin(l) + Math.cos(d) * Math.cos(l) * Math.cos(hour);
  const east = -Math.cos(d) * Math.sin(hour);
  const north = Math.sin(d) * Math.cos(l) - Math.cos(d) * Math.sin(l) * Math.cos(hour);
  return {
    azimuth: turn(Math.atan2(east, north) / RAD),
    altitude: Math.asin(Math.min(Math.max(up, -1), 1)) / RAD,
  };
}

export function toDirection({ azimuth, altitude }: Horizontal): Direction {
  const [a, h] = [azimuth * RAD, altitude * RAD];
  return [Math.cos(h) * Math.sin(a), Math.sin(h), -Math.cos(h) * Math.cos(a)];
}
