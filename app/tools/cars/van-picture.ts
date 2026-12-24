// The minibus, drawn from nothing: the original carries a scanned paper cut-out, which must not
// ship. Only the places of windows, lamps and trims follow its texture coordinates: both flanks
// share one drawing, the nose, the windscreen and the tail are drawn as halves that the model
// mirrors. Coordinates are units of a 1400 wide upright picture.
import type { Pixels } from './image';
import { LENS, LINE, ORANGE, penFor, RED, RUBBER, SHEET } from './picture-tools';
import type { Box, Pen, Point } from './picture-tools';
import type { Rgb } from './recipes';

const VIEW = 1400;
/** Middle of the mirrored halves. */
const MIDDLE = 690;
const JOINT_WIDTH = 2;
/** Bumpers and rub strips: plastic a little lighter than rubber. */
const PLASTIC: Rgb = [46, 47, 50];
const SLOT: Rgb = [10, 10, 11];
const BRIGHT: Rgb = [196, 200, 206];

const SIDE_WINDOWS: readonly Box[] = [
  [497, 924, 667, 1050],
  [690, 923, 858, 1050],
  [876, 921, 965, 1050],
];
const DOOR_WINDOW: readonly Point[] = [
  [406, 929],
  [456, 923],
  [458, 927],
  [452, 1047],
  [447, 1055],
  [377, 1068],
  [324, 1069],
  [322, 1056],
  [348, 995],
  [371, 960],
];
const REAR_WINDOW: readonly Point[] = [
  [1037, 713],
  [1096, 711],
  [1105, 721],
  [1105, 830],
  [1096, 838],
  [1039, 821],
  [1034, 814],
  [1034, 717],
];
/** From the front bumper over the arch of the front wheel to the step under the door. */
const LOWER_NOSE: readonly Point[] = [
  [180, 1209],
  [257, 1209],
  [275, 1183],
  [290, 1175],
  [308, 1172],
  [327, 1172],
  [344, 1180],
  [357, 1194],
  [371, 1217],
  [391, 1263],
  [450, 1263],
  [466, 1253],
  [484, 1253],
  [484, 1302],
  [180, 1302],
];
const REAR_ARCH: readonly Point[] = [
  [708, 1284],
  [712, 1277],
  [717, 1261],
  [722, 1245],
  [731, 1230],
  [743, 1219],
  [756, 1214],
  [776, 1211],
  [795, 1215],
  [807, 1224],
  [816, 1238],
  [827, 1256],
  [834, 1284],
];
const SIDE_JOINTS: readonly (readonly Point[])[] = [
  // Front door.
  [
    [312, 1066],
    [312, 1174],
  ],
  [
    [396, 914],
    [476, 911],
    [476, 1256],
  ],
  // Sliding door.
  [
    [485, 1256],
    [485, 911],
    [680, 911],
    [680, 1272],
  ],
];
const SIDE_TRIMS: readonly Box[] = [
  // Rub strip and the rail of the sliding door.
  [372, 1196, 990, 1203],
  [684, 1131, 868, 1135],
  // Handles and the vent behind the last window.
  [411, 1121, 449, 1130],
  [455, 1122, 459, 1129],
  [474, 1067, 478, 1098],
  [971, 970, 981, 1028],
  // Corner of the rear bumper.
  [967, 1212, 1000, 1270],
];

function drawSide(pen: Pen): void {
  for (const joint of SIDE_JOINTS) pen.line(joint, JOINT_WIDTH, LINE);
  const gutter: Point[] = [
    [384, 915],
    [480, 907],
    [990, 905],
  ];
  pen.line(gutter, 4, RUBBER);
  // Plastic corner between the windscreen and the door.
  const corner: Point[] = [
    [274, 1066],
    [304, 1026],
    [314, 1040],
    [313, 1074],
  ];
  pen.polygon(corner, RUBBER);
  pen.line([...DOOR_WINDOW, DOOR_WINDOW[0]!], 5, RUBBER);
  pen.glass(DOOR_WINDOW);
  pen.box([393, 934, 397, 1066], 0, RUBBER);
  for (const box of SIDE_WINDOWS) pen.window(box, 12, 4);
  pen.box([581, 924, 584, 1050], 0, RUBBER);
  const sill: Point[] = [
    [484, 1277],
    [709, 1277],
  ];
  const tailSill: Point[] = [
    [832, 1279],
    [970, 1262],
  ];
  pen.line(sill, 10, PLASTIC);
  pen.line(tailSill, 8, PLASTIC);
  pen.line(REAR_ARCH, 8, RUBBER);
  pen.polygon(LOWER_NOSE, PLASTIC);
  for (const box of SIDE_TRIMS) pen.box(box, 1, RUBBER);
  // The tail lamp reaches round the corner.
  drawTailLamp((from, to, colour) =>
    pen.box([989, 1085 + from * 81, 1000, 1085 + to * 81], 0, colour),
  );
}

/** Indicator, brake light and reversing light from the top (0) to the bottom (1) of the lamp. */
function drawTailLamp(part: (from: number, to: number, colour: Rgb) => void): void {
  part(0, 1, RUBBER);
  part(0.03, 0.27, ORANGE);
  part(0.3, 0.7, RED);
  part(0.74, 0.97, LENS);
}

function drawNose(pen: Pen): void {
  // Bumper: its lower edge is at the left and reaches a little over to the right border.
  pen.box([0, MIDDLE - 10, 77, 890], 0, PLASTIC);
  pen.box([VIEW - 8, MIDDLE - 10, VIEW, 890], 0, PLASTIC);
  pen.box([12, MIDDLE - 10, 34, 790], 4, SLOT);
  for (const x of [18, 25]) pen.box([x, MIDDLE - 10, x + 2, 788], 0, PLASTIC);
  pen.round([24, 830, 8], LENS, 3);
  pen.box([54, MIDDLE - 10, 57, 886], 0, SLOT);
  // Grille: chrome bars along the car's width.
  const grille: Point[] = [
    [76, 610],
    [111, 574],
    [111, 808],
    [76, 772],
  ];
  pen.polygon(grille, BRIGHT);
  const opening: Point[] = [
    [82, 625],
    [105, 594],
    [105, 789],
    [82, 760],
  ];
  pen.polygon(opening, SLOT);
  for (const x of [87, 93, 99]) pen.box([x, 612, x + 2.5, 770], 0, BRIGHT);
  // Headlamp with the indicator at its outer end; the slanting side keeps clear of the bonnet.
  const lens: Point[] = [
    [84, 822],
    [106, 822],
    [137, 872],
    [137, 896],
    [84, 896],
  ];
  pen.polygon(lens, LENS);
  pen.box([84, 875, 137, 896], 0, ORANGE);
  pen.box([84, 873, 137, 875], 0, RUBBER);
}

function drawWindscreen(pen: Pen): void {
  const rubber: Point[] = [
    [217, MIDDLE - 10],
    [371, MIDDLE - 10],
    [371, 868],
    [230, 890],
    [217, 890],
  ];
  pen.polygon(rubber, RUBBER);
  const pane: Point[] = [
    [232, MIDDLE - 10],
    [365, MIDDLE - 10],
    [365, 838],
    [360, 853],
    [337, 864],
    [242, 871],
    [237, 850],
    [232, 789],
  ];
  pen.glass(pane);
}

function drawRoofAndTail(pen: Pen): void {
  pen.box([570, MIDDLE - 10, 637, 787], 14, RUBBER);
  pen.window([582, MIDDLE - 10, 625, 774], 10, 0);
  // Two doors; the roof is at the left, the bumper at the right.
  const doors: Point[] = [
    [989, MIDDLE - 5],
    [989, 838],
    [1036, 860],
    [1130, 868],
    [1222, 868],
  ];
  pen.line(doors, JOINT_WIDTH, LINE);
  pen.box([989, MIDDLE - 6, 1224, MIDDLE + 2], 0, LINE);
  pen.line([...REAR_WINDOW, REAR_WINDOW[0]!], 7, RUBBER);
  pen.glass(REAR_WINDOW);
  pen.box([1147, 698, 1153, 722], 1, RUBBER);
  for (const x of [1022, 1124, 1206]) pen.box([x, 864, x + 9, 872], 1, RUBBER);
  pen.box([1224, MIDDLE - 10, 1264, 902], 0, PLASTIC);
  pen.box([1243, 832, 1254, 865], 0, RED);
  drawTailLamp((from, to, colour) =>
    pen.box([1134.5 + from * 55, 874.5, 1134.5 + to * 55, 900], 0, colour),
  );
}

export function drawVan(picture: Pixels): void {
  const pen = penFor(picture, VIEW);
  pen.box([0, 0, VIEW, (VIEW * picture.height) / picture.width], 0, SHEET);
  drawNose(pen);
  drawWindscreen(pen);
  drawRoofAndTail(pen);
  drawSide(pen);
}
