// Names by which tiles, pages and the look rules know the landmarks. No imports: workers and the
// main thread share it.

/** Node of the light version of a landmark in a map tile. */
export const HERO_LOD = 'hero_lod_';
/** The one thing that owns every triangle of a full model: hiding it hides the model. */
export const heroThing = (id: string): string => `hero_full_${id}`;
export const heroPage = (id: string): string => `hero/${id}`;
/**
 * Prefix of the material names of a landmark. The look table keeps the real name; the draw class
 * reads this one and finds a building, also where the paint is called `gravel` or `car_blue`.
 */
export const STANDING = 'hero/';
/** The name without that prefix, for rules that know the paint of landmarks. */
export const bareName = (material: string): string =>
  material.startsWith(STANDING) ? material.slice(STANDING.length) : material;
