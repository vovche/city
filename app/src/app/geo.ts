/** WGS84 conversion for the world of the town (local metres: x east, z south). */
import { OKHTYRKA, TOWN } from './town';

export interface LatLon {
  lat: number;
  lon: number;
}

/** The origin used by map/generator (stages/01_setup.py). */
export const TOWN_ORIGIN: LatLon = TOWN.origin;
/** For places that exist in Okhtyrka only. */
export const OKHTYRKA_ORIGIN: LatLon = OKHTYRKA.origin;

const M_PER_DEG_LAT = 110574.0;
const M_PER_DEG_LON = 111320.0 * Math.cos((TOWN_ORIGIN.lat * Math.PI) / 180);

export function localToLatLon(x: number, z: number): LatLon {
  return {
    lat: TOWN_ORIGIN.lat - z / M_PER_DEG_LAT,
    lon: TOWN_ORIGIN.lon + x / M_PER_DEG_LON,
  };
}

export function latLonToLocal(lat: number, lon: number): { x: number; z: number } {
  return {
    x: (lon - TOWN_ORIGIN.lon) * M_PER_DEG_LON,
    z: (TOWN_ORIGIN.lat - lat) * M_PER_DEG_LAT,
  };
}

export function googleMapsUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps?q=${lat.toFixed(6)},${lon.toFixed(6)}`;
}

/** Accepts a plain `lat,lon`, a Google Maps URL, or a link with `!3d...!4d...`. */
export function parseCoordinates(text: string): LatLon | null {
  const value = text.trim();
  if (!value) return null;
  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|ll|center|destination)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(value);
    if (!match) continue;
    const lat = Number(match[1]);
    const lon = Number(match[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) continue;
    return { lat, lon };
  }
  return null;
}
