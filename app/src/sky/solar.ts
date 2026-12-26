// Sun and Moon by Schlyter's short series: a tenth of a degree or better. Pure.
import {
  daysSinceJ2000,
  RAD,
  toHorizontal,
  turn,
  type Equatorial,
  type Horizontal,
  type Observer,
} from './astronomy';

const sin = (d: number): number => Math.sin(d * RAD);
const cos = (d: number): number => Math.cos(d * RAD);
const atan2 = (y: number, x: number): number => Math.atan2(y, x) / RAD;

/** Days of Schlyter's series, counted from 2000 January 0.0. */
const dayNumber = (at: Date): number => daysSinceJ2000(at) + 1.5;

const tilt = (d: number): number => 23.4393 - 3.563e-7 * d;

/** Ecliptic longitude and latitude to equatorial. */
function equatorial(lon: number, lat: number, d: number): Equatorial {
  const e = tilt(d);
  const x = cos(lon) * cos(lat);
  const y = sin(lon) * cos(lat) * cos(e) - sin(lat) * sin(e);
  const z = sin(lon) * cos(lat) * sin(e) + sin(lat) * cos(e);
  return { ra: turn(atan2(y, x)), dec: atan2(z, Math.hypot(x, y)) };
}

function sunOrbit(d: number) {
  const perihelion = 282.9404 + 4.70935e-5 * d;
  const eccentricity = 0.016709 - 1.151e-9 * d;
  const anomaly = turn(356.047 + 0.9856002585 * d);
  const eccentric =
    anomaly + (eccentricity / RAD) * sin(anomaly) * (1 + eccentricity * cos(anomaly));
  const x = cos(eccentric) - eccentricity;
  const y = Math.sqrt(1 - eccentricity ** 2) * sin(eccentric);
  return { longitude: turn(atan2(y, x) + perihelion), anomaly, mean: anomaly + perihelion };
}

export const sunPosition = (at: Date): Equatorial =>
  equatorial(sunOrbit(dayNumber(at)).longitude, 0, dayNumber(at));

/** Geocentric ecliptic place of the Moon; distance in Earth radii. */
function moonOrbit(d: number) {
  const node = 125.1228 - 0.0529538083 * d;
  const inclination = 5.1454;
  const perigee = 318.0634 + 0.1643573223 * d;
  const [a, e] = [60.2666, 0.0549];
  const anomaly = turn(115.3654 + 13.0649929509 * d);
  let eccentric = anomaly + (e / RAD) * sin(anomaly) * (1 + e * cos(anomaly));
  for (let k = 0; k < 3; k++)
    eccentric -= (eccentric - (e / RAD) * sin(eccentric) - anomaly) / (1 - e * cos(eccentric));
  const x = a * (cos(eccentric) - e);
  const y = a * Math.sqrt(1 - e * e) * sin(eccentric);
  const distance = Math.hypot(x, y);
  const arg = atan2(y, x) + perigee;
  const xh = cos(node) * cos(arg) - sin(node) * sin(arg) * cos(inclination);
  const yh = sin(node) * cos(arg) + cos(node) * sin(arg) * cos(inclination);
  const zh = sin(arg) * sin(inclination);

  // The pulls of the Sun.
  const sun = sunOrbit(d);
  const mean = anomaly + perigee + node;
  const elongation = mean - sun.mean;
  const latitudeArg = mean - node;
  const [m, s, D, F] = [anomaly, sun.anomaly, elongation, latitudeArg];
  const longitude =
    atan2(yh, xh) -
    1.274 * sin(m - 2 * D) +
    0.658 * sin(2 * D) -
    0.186 * sin(s) -
    0.059 * sin(2 * m - 2 * D) -
    0.057 * sin(m - 2 * D + s) +
    0.053 * sin(m + 2 * D) +
    0.046 * sin(2 * D - s) +
    0.041 * sin(m - s) -
    0.035 * sin(D) -
    0.031 * sin(m + s) -
    0.015 * sin(2 * F - 2 * D) +
    0.011 * sin(m - 4 * D);
  const latitude =
    atan2(zh, Math.hypot(xh, yh)) -
    0.173 * sin(F - 2 * D) -
    0.055 * sin(m - F - 2 * D) -
    0.046 * sin(m + F - 2 * D) +
    0.033 * sin(F + 2 * D) +
    0.017 * sin(2 * m + F);
  return {
    longitude: turn(longitude),
    latitude,
    distance: distance - 0.58 * cos(m - 2 * D) - 0.46 * cos(2 * D),
  };
}

export interface Moon extends Horizontal {
  /** Lit share of the disc, 0 new … 1 full. */
  illuminated: number;
  /** Between new and full. */
  waxing: boolean;
}

export function moonAt(observer: Observer, at: Date): Moon {
  const d = dayNumber(at);
  const moon = moonOrbit(d);
  const sun = sunOrbit(d);
  const place = toHorizontal(equatorial(moon.longitude, moon.latitude, d), observer, at);
  // Seen from the ground, not from the centre of the Earth: up to a degree lower.
  const parallax = Math.asin(1 / moon.distance) / RAD;
  const apart = cos(moon.latitude) * cos(moon.longitude - sun.longitude);
  return {
    azimuth: place.azimuth,
    altitude: place.altitude - parallax * cos(place.altitude),
    illuminated: (1 - apart) / 2,
    waxing: turn(moon.longitude - sun.longitude) < 180,
  };
}
