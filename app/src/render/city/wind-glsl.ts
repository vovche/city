// One wind for everything that grows: gusts travel over the town, trees and grass bow together.

/** Direction the wind blows to, along x and z. */
export const WIND_DIRECTION = [0.83, 0.56] as const;

/** Needs `uniform` time in seconds from the caller, so that shadow passes can stand still. */
export const WIND_GLSL = `
/** Strength of the gust at a place, about 0..1; multiply by the give of the plant in metres. */
float gustAt(vec2 xz, float seconds) {
  float along = dot(xz, vec2(${WIND_DIRECTION[0]}, ${WIND_DIRECTION[1]}));
  float wide = sin(along * 0.045 - seconds * 0.9) + 0.6 * sin(along * 0.11 - seconds * 1.7 + xz.x * 0.03);
  return 0.35 + 0.22 * wide + 0.08 * sin(seconds * 3.1 + xz.x * 0.9 + xz.y * 1.3);
}
vec2 windAt(vec2 xz, float seconds) {
  return vec2(${WIND_DIRECTION[0]}, ${WIND_DIRECTION[1]}) * gustAt(xz, seconds);
}
`;
