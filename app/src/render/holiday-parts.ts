// The primitives the calendar's things are made of: coloured boxes, cylinders and balls.
// Sizes and places in metres; a thing stands on y = 0 and is larger than life, so it is seen.

export type Rgb = readonly [number, number, number];
export type Three = readonly [number, number, number];
export interface Part {
  kind: 'box' | 'tube' | 'ball' | 'snow';
  /** box: width, height, depth; tube: top, height, bottom diameter; ball: diameters. */
  size: Three;
  at: Three;
  colour: Rgb;
  /** Euler angles, rad. */
  turn?: Three;
}

export const C = {
  wood: [0.45, 0.28, 0.14], bark: [0.3, 0.2, 0.12], white: [0.93, 0.93, 0.9],
  black: [0.06, 0.06, 0.07], grey: [0.55, 0.56, 0.58], snow: [0.9, 0.93, 0.98],
  red: [0.82, 0.1, 0.08], orange: [0.95, 0.45, 0.05], yellow: [0.98, 0.8, 0.1],
  straw: [0.85, 0.66, 0.22], green: [0.14, 0.45, 0.16], lime: [0.5, 0.68, 0.22],
  dark: [0.07, 0.27, 0.12], blue: [0.12, 0.35, 0.8], water: [0.45, 0.72, 0.95],
  violet: [0.5, 0.2, 0.7], brown: [0.38, 0.24, 0.14], clay: [0.72, 0.36, 0.2],
  cream: [0.94, 0.86, 0.65], pink: [0.9, 0.45, 0.5],
} as const satisfies Record<string, Rgb>; // prettier-ignore

export const box = (size: Three, at: Three, colour: Rgb, turn?: Three): Part => ({
  kind: 'box',
  size,
  at,
  colour,
  turn,
});
export const tube = (size: Three, at: Three, colour: Rgb, turn?: Three): Part => ({
  kind: 'tube',
  size,
  at,
  colour,
  turn,
});
export const ball = (size: Three, at: Three, colour: Rgb, turn?: Three): Part => ({
  kind: 'ball',
  size,
  at,
  colour,
  turn,
});
export const snowLump = (size: Three, at: Three): Part => ({
  kind: 'snow',
  size,
  at,
  colour: C.snow,
});
/** `count` parts round the vertical axis. */
export const ring = (count: number, make: (x: number, z: number, angle: number, i: number) => Part): Part[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    return make(Math.cos(angle), Math.sin(angle), angle, i);
  }); // prettier-ignore

/** A low stand that carries a small thing to the height of a hand. */
export const stand = (): Part[] => [
  tube([0.1, 0.7, 0.16], [0, 0.35, 0], C.wood),
  tube([0.55, 0.06, 0.55], [0, 0.72, 0], C.wood),
];
export const onStand = (parts: Part[]): Part[] => [
  ...stand(),
  ...parts.map(p => ({ ...p, at: [p.at[0], p.at[1] + 0.75, p.at[2]] as Three })),
];
