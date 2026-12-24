// What each slot of the hero car is made of, in the part classes that every car shares.
import type { PartClass } from '../../traffic/car-parts';
import { Slot } from './hero-slots';

export interface SlotLook {
  part: PartClass;
  /** sRGB 0…1. */
  colour: readonly [number, number, number];
}

export const HERO_LOOKS: Record<Slot, SlotLook> = {
  [Slot.paint]: { part: 'body', colour: [1, 1, 1] },
  [Slot.glass]: { part: 'glass', colour: [0.055, 0.055, 0.055] },
  [Slot.gloss]: { part: 'gloss', colour: [0.03, 0.03, 0.035] },
  [Slot.plastic]: { part: 'trim', colour: [0.08, 0.08, 0.085] },
  [Slot.chrome]: { part: 'chrome', colour: [0.7, 0.71, 0.73] },
  [Slot.tyre]: { part: 'tyre', colour: [0.09, 0.09, 0.1] },
  [Slot.rim]: { part: 'rim', colour: [0.66, 0.68, 0.72] },
  [Slot.disc]: { part: 'disc', colour: [0.45, 0.44, 0.43] },
  [Slot.caliper]: { part: 'gloss', colour: [0.75, 0.06, 0.03] },
  [Slot.lamp]: { part: 'frontLamp', colour: [0.82, 0.86, 0.9] },
  [Slot.drl]: { part: 'frontLamp', colour: [0.95, 0.97, 1] },
  [Slot.tail]: { part: 'rearLamp', colour: [0.78, 0.05, 0.04] },
  [Slot.plate]: { part: 'plate', colour: [0.85, 0.86, 0.85] },
  [Slot.well]: { part: 'trim', colour: [0.03, 0.03, 0.03] },
  [Slot.lens]: { part: 'rearLamp', colour: [0.4, 0.025, 0.02] },
};
