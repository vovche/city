// The night sky over Okhtyrka at a moment, ready for the renderer. Pure.
import { OKHTYRKA_ORIGIN } from '../app/geo';
import { toDirection, toHorizontal, type Direction } from './astronomy';
import { placeOf, STARS } from './catalogue';
import { moonAt, sunPosition } from './solar';
import { buildStarMap } from './star-map';

export interface RealSky {
  /** Texture of star-map.ts. */
  stars: Uint8Array;
  moon: { direction: Direction; illuminated: number };
  /** Direction to the sun (under the horizon at night): the lit side of the Moon. */
  sun: Direction;
}

export function realSky(at: Date): RealSky {
  const observer = OKHTYRKA_ORIGIN;
  const moon = moonAt(observer, at);
  return {
    stars: buildStarMap(
      STARS.map(star => ({
        direction: toDirection(placeOf(star, observer, at)),
        magnitude: star.magnitude,
        colour: star.colour,
      })),
    ),
    moon: { direction: toDirection(moon), illuminated: moon.illuminated },
    sun: toDirection(toHorizontal(sunPosition(at), observer, at)),
  };
}
