// The colours of the interior, read off photographs: whitewash, a cream crown, a pale blue dome.
import type { Paint, Rgb } from './builder';

const paint = (color: Rgb, gloss = 0, grain = 0): Paint => ({ color, gloss, grain });

export const WHITE = paint([0.93, 0.92, 0.9], 0, 0.5);
export const MOULDING = paint([0.98, 0.97, 0.95], 0, 0.2);
export const DADO = paint([0.82, 0.83, 0.84], 0, 0.6);
export const CREAM = paint([0.96, 0.86, 0.62], 0, 0.45);
export const OCHRE = paint([0.78, 0.67, 0.43], 0, 0.5);
export const BLUE_PLASTER = paint([0.73, 0.85, 0.87], 0, 0.45);
export const DOME_BLUE = paint([0.66, 0.82, 0.9], 0, 0.35);
export const RIB = paint([0.93, 0.83, 0.5], 0.25);
export const GOLD = paint([0.9, 0.68, 0.24], 0.85);
export const BRASS = paint([0.72, 0.53, 0.2], 0.9);
export const IVORY = paint([0.95, 0.91, 0.79], 0.15);
export const WOOD = paint([0.42, 0.23, 0.11], 0.2, 0.8);
export const IRON = paint([0.16, 0.14, 0.12], 0.3);
export const RED = paint([0.55, 0.08, 0.09], 0, 0.6);
export const BLUE_CLOTH = paint([0.2, 0.42, 0.66], 0.1, 0.6);
export const LINEN = paint([0.95, 0.94, 0.9], 0, 0.5);
export const LEAF = paint([0.16, 0.36, 0.14], 0.1, 0.9);
export const WAX = paint([0.93, 0.78, 0.42], 0.1);
