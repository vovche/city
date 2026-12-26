// Where snow lies: up to six discs of the town, read by every lit program through the frame block
// (light/snow-glsl.ts). One disc with a huge radius is a winter over the whole map.

export const SNOW_DISCS = 6;
/** x, z, radius m, amount 0..1 for each disc. */
export const snowDiscs = new Float32Array(SNOW_DISCS * 4);

export interface SnowDisc {
  x: number;
  z: number;
}

/** Lays snow round the places; an empty list takes it away. */
export function setSnow(places: readonly SnowDisc[], radiusM: number, amount = 1): void {
  snowDiscs.fill(0);
  places.slice(0, SNOW_DISCS).forEach(({ x, z }, i) => {
    snowDiscs.set([x, z, radiusM, amount], i * 4);
  });
}
