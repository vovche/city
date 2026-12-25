// The schoolyard's spruces as plants of the city forest, so they are the very trees of the town
// square: the same models, leaves, light and distance levels.
import type { PlantRow } from '../render/forest/plants';
import { SPECIES_NUMBER } from '../render/forest/species';
import { schoolGroundY, schoolTreePlaces } from './school-layout';
import { schoolToWorld, schoolYToWorld } from './school-world';

/** Height of a grown spruce of the town, m, and of a single young one as its share. */
const GROWN_M = 13;
const YOUNG = 0.8;
/** Every how many trees one is a blue spruce, as around the square. */
const BLUE_EVERY = 4;
/** Width class of an ordinary crown (plants.ts). */
const MIDDLE = 1;

export function schoolPlanting(): PlantRow[] {
  return schoolTreePlaces().map((place, i) => ({
    ...schoolToWorld(place.x, place.z),
    y: schoolYToWorld(schoolGroundY(place.x, place.z)),
    height: GROWN_M * (place.spruce ?? YOUNG),
    species: SPECIES_NUMBER[i % BLUE_EVERY === 0 ? 'blue_spruce' : 'spruce'],
    look: MIDDLE,
  }));
}
