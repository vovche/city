// Material slots of the hero car: one sub-mesh per slot, the same order in every hero mesh so a
// single MultiMaterial per paint serves the body and the wheels.
export const Slot = {
  paint: 0,
  glass: 1,
  gloss: 2,
  plastic: 3,
  chrome: 4,
  tyre: 5,
  rim: 6,
  disc: 7,
  caliper: 8,
  lamp: 9,
  drl: 10,
  tail: 11,
  plate: 12,
  well: 13,
  lens: 14,
} as const;

export type Slot = (typeof Slot)[keyof typeof Slot];

export const SLOT_COUNT = 15;
