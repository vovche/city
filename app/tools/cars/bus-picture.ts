// The sides of the bus, drawn from nothing: the original carries an agency's photograph, which must
// not ship. Only the places of windows, doors and lamps follow it, because the model's texture
// coordinates do. Coordinates are pixels of a 1400 px wide upright picture.
import type { Pixels } from './image';
import { LENS, LINE, ORANGE, penFor, RED, RUBBER, SHEET } from './picture-tools';
import type { Box, Spot } from './picture-tools';

const VIEW = 1400;

const WINDOWS: readonly Box[] = [
  [77, 64, 343, 173],
  [99, 361, 317, 437],
  [470, 73, 565, 154],
  [672, 73, 765, 154],
  [772, 73, 964, 154],
  [1074, 73, 1166, 154],
  [1174, 73, 1323, 160],
  [438, 354, 502, 458],
  [505, 364, 600, 444],
  [606, 362, 797, 443],
  [808, 362, 1003, 443],
  [1008, 362, 1200, 443],
  [1210, 362, 1304, 443],
];
const DOORS: readonly Box[] = [
  [570, 82, 666, 282],
  [972, 82, 1068, 282],
];
const DOOR_WINDOWS: readonly Box[] = [
  [578, 92, 658, 225],
  [980, 92, 1060, 225],
];
/** Joints of the panels, thin boxes. */
const JOINTS: readonly Box[] = [
  [467, 238, 1345, 240],
  [430, 527, 1312, 529],
  [62, 234, 350, 236],
  [62, 527, 346, 529],
  [105, 444, 311, 446],
  [105, 444, 107, 527],
  [309, 444, 311, 527],
  [830, 240, 832, 283],
  [933, 240, 935, 283],
  [697, 529, 699, 573],
  [840, 529, 842, 573],
  [985, 529, 987, 573],
  [1120, 529, 1122, 573],
];
const ARCHES: readonly Spot[] = [
  [733, 266, 51],
  [1207, 266, 51],
  [567, 556, 51],
  [1040, 556, 51],
];
const DARK_PARTS: readonly Box[] = [
  [150, 239, 262, 251],
  [66, 560, 346, 574],
  [197, 479, 217, 485],
  [44, 94, 63, 132],
  [354, 94, 373, 132],
  [1337, 84, 1349, 132],
  [424, 380, 435, 420],
];
const HEADLAMPS: readonly Spot[] = [
  [102, 247, 10],
  [124, 247, 10],
  [289, 247, 10],
  [312, 247, 10],
];
const REAR_X = [86, 330] as const;
const RED_LAMPS: readonly Spot[] = REAR_X.flatMap((x): Spot[] => [
  [x, 477, 8],
  [x, 513, 8],
]);
const INDICATORS: readonly Spot[] = [
  [79, 245, 7],
  [336, 245, 7],
  ...REAR_X.map((x): Spot => [x, 492, 8]),
];
const SIDE_LAMPS: readonly Box[] = [
  [1145, 171, 1160, 180],
  [508, 264, 522, 272],
  [803, 264, 817, 272],
  [1104, 264, 1118, 272],
  [612, 461, 628, 470],
  [655, 554, 668, 562],
  [955, 554, 969, 562],
  [1250, 554, 1264, 562],
  [83, 541, 97, 549],
  [317, 541, 331, 549],
];

export function drawBus(picture: Pixels): void {
  const pen = penFor(picture, VIEW);
  pen.box([0, 0, VIEW, (VIEW * picture.height) / picture.width], 0, SHEET);
  for (const box of JOINTS) pen.box(box, 0, LINE);
  for (const box of DOORS) {
    const [left, top, right, bottom] = box;
    pen.box([left - 2, top - 2, right + 2, bottom + 2], 4, LINE);
    pen.box(box, 2, SHEET);
  }
  for (const box of [...WINDOWS, ...DOOR_WINDOWS]) pen.window(box, 6, 2);
  for (const spot of ARCHES) pen.round(spot, RUBBER);
  for (const box of DARK_PARTS) pen.box(box, 3, RUBBER);
  for (const spot of HEADLAMPS) pen.round(spot, LENS, 2);
  for (const spot of RED_LAMPS) pen.round(spot, RED);
  for (const spot of INDICATORS) pen.round(spot, ORANGE);
  for (const box of SIDE_LAMPS) pen.box(box, 2, ORANGE);
}
