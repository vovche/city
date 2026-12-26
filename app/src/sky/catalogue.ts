// Stars and constellations for the sky, and for whoever teaches to find them. Pure.
import {
  precess,
  toHorizontal,
  type Equatorial,
  type Horizontal,
  type Observer,
} from './astronomy';
import { CONSTELLATION_DATA, STAR_DATA, STAR_NAME_DATA } from './catalogue-data';

export interface Star extends Equatorial {
  /** Hipparcos number. */
  hip: number;
  magnitude: number;
  /** Colour index B-V: below 0 blue, above 1 orange. */
  colour: number;
  name?: string;
  /** Ukrainian name. */
  title?: string;
}

export interface Constellation {
  /** IAU abbreviation. */
  id: string;
  name: string;
  /** Ukrainian name. */
  title: string;
  /** Figure: broken lines through J2000 places. */
  lines: readonly (readonly Equatorial[])[];
}

const names = new Map(
  STAR_NAME_DATA.split(';').map(entry => {
    const [hip, name, title] = entry.split(':');
    return [Number(hip), { name, title: title || undefined }];
  }),
);

/** Brightest first. */
export const STARS: readonly Star[] = STAR_DATA.split(';').map(entry => {
  const [hip, ra, dec, magnitude, colour] = entry.split(' ').map(Number) as number[];
  return {
    hip: hip!,
    ra: ra!,
    dec: dec!,
    magnitude: magnitude!,
    colour: colour!,
    ...names.get(hip!),
  };
});

export const CONSTELLATIONS: readonly Constellation[] = CONSTELLATION_DATA.split('\n').map(row => {
  const [id, name, title, paths] = row.split('|') as [string, string, string, string];
  return {
    id,
    name,
    title,
    lines: paths.split(';').map(path =>
      path.split(' ').map(point => {
        const [ra, dec] = point.split(',').map(Number) as [number, number];
        return { ra, dec };
      }),
    ),
  };
});

/** By the Latin, English or Ukrainian name. */
export const findStar = (name: string): Star | undefined =>
  STARS.find(star => star.name === name || star.title === name);

/** Where a J2000 place of the catalogue stands. */
export const placeOf = (at: Equatorial, observer: Observer, when: Date): Horizontal =>
  toHorizontal(precess(at, when), observer, when);
