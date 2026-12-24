// The bus and the minibus. Their originals have windows, lamps and adverts in a photograph or a
// scan, so the pictures are drawn anew (bus-picture.ts, van-picture.ts).
import { drawBus } from './bus-picture';
import { classifyDrawn } from './picture-tools';
import { BLACK, CHROME, type Recipe } from './recipes';
import { drawVan } from './van-picture';

export const BUS_RECIPES: Record<string, Recipe> = {
  bogdan: {
    turns: 2,
    scale: 1.13836,
    front: { x: 0.98, z: -2.575, radius: 0.365, width: 0.28 },
    rear: { x: 0.92, z: 1.285, radius: 0.365, width: 0.42 },
    paint: [0.9, 0.9, 0.86],
    plates: { front: 0.42, rear: 0.62 },
    rules: [
      { material: /^Circle/, part: 'drop' },
      { y: [0.5, 0.86], z: [-4, -3.4], x: [0.6, 1.2], part: 'frontLamp' },
      { y: [0.45, 1.3], z: [3.6, 4], x: [0.75, 1.2], part: 'rearLamp' },
      { part: 'body' },
    ],
    textures: [
      {
        image: 1,
        size: 1536,
        flip: true,
        draw: drawBus,
        classify: classifyDrawn,
      },
    ],
  },
  gazelle: {
    turns: 3,
    scale: 1.02985,
    ground: /^\.011$/,
    front: { x: 0.7, z: -1.525, radius: 0.315, width: 0.26 },
    rear: { x: 0.55, z: 1.03, radius: 0.32, width: 0.42 },
    paint: [0.96, 0.72, 0.16],
    plates: { front: 0.44, rear: 0.62 },
    rules: [
      { material: /^\.00[89]$/, part: 'drop' },
      { material: /^\.003$/, part: 'frontLamp' },
      { material: /^\.002$/, part: 'chrome' },
      { material: /^\.0(05|14)$/, part: 'chrome', colour: CHROME },
      { material: /^\.01[056]$/, part: 'trim', colour: BLACK },
      { material: /^material$/, y: [0, 0.72], smeared: true, part: 'trim', colour: BLACK },
      // The step in the rear bumper; its picture lies on the roof.
      { x: [0, 0.22], y: [0.39, 0.47], z: [2.28, 2.4], part: 'trim', colour: BLACK },
      { material: /^material$/, x: [0.6, 1], y: [0.55, 1.2], z: [2.2, 2.5], part: 'rearLamp' },
      { part: 'body' },
    ],
    textures: [
      {
        image: 0,
        size: 1024,
        flip: true,
        draw: drawVan,
        classify: classifyDrawn,
      },
    ],
  },
};
