import type { Colour } from '../bus-parts';
import type { BusDetails } from '../bus-details';
import { paint as p, sides, type Vec } from './paint';

const COAT = [0.225, 0.257, 0.197] as const;
const LIP = [0.336, 0.369, 0.282] as const;
const PANE = [0.055, 0.097, 0.123] as const;
const GLASS = [0.148, 0.252, 0.271] as const;
const BRASS = [0.468, 0.357, 0.201] as const;

function windscreens(b: BusDetails, s: number) {
  const at = (x: number, y: number, d: number): Vec => [s * x, y, -1.482 + (y - 1.735) * 0.701 - d];
  function sheet(i: number, d: number, c: Colour) {
    b.panel(
      c,
      at(0.027 + i, 1.746 + i, d),
      at(0.971 - i, 1.746 + i, d),
      at(0.892 - i, 2.34 - i, d),
      at(0.027 + i, 2.34 - i, d),
      [0, 1, -1],
    );
  }
  sheet(0, 0.01, p.forest);
  sheet(0.023, 0.018, LIP);
  sheet(0.053, 0.023, p.rubber);
  sheet(0.075, 0.026, PANE);
  b.panel(
    GLASS,
    at(0.114, 1.83, 0.029),
    at(0.89, 1.83, 0.029),
    at(0.882, 1.91, 0.029),
    at(0.114, 1.87, 0.029),
    [0, 1, -1],
  );
  b.tube(p.steel, 0.023, at(0.947, 1.73, 0.02), at(0.91, 2.325, 0.02));
  // Recessed washer nozzle, wiper arm and blade.
  b.tube(p.black, 0.015, at(0.799, 1.749, 0.038), at(0.472, 1.854, 0.048));
  b.tube(p.black, 0.012, at(0.185, 1.864, 0.055), at(0.75, 1.845, 0.055));
  b.boxes.push([p.black, 0.071, 0.036, 0.067, s * 0.795, 1.746, -1.538]);
  b.tube(p.edge, 0.006, [s * 1.065, 2.302, -1.151], [s * 1.094, 1.537, -2.814], 4);
  // Hood latches and a slotted cooling panel.
  b.boxes.push([p.forest, 0.111, 0.056, 0.205, s * 0.766, 1.717, -1.718]);
  for (let i = 0; i < 13; i++) {
    const z = -2.129 + 0.045 * i;
    const rise = (z + 2.956) * 0.139;
    b.boxes.push(
      [p.rubber, 0.022, 0.103 + rise * 0.35, 0.035, s * 1.129, 1.38 + rise, z],
      [LIP, 0.025, 0.102 + rise * 0.35, 0.012, s * 1.137, 1.378 + rise, z - 0.011],
    );
  }
}

function headlights(b: BusDetails, s: number) {
  const x = s * 0.834;
  b.boxes.push(
    [p.black, 0.534, 0.265, 0.042, x, 1.312, -2.969],
    [COAT, 0.52, 0.094, 0.145, x, 1.112, -2.934],
    [p.leaf, 0.568, 0.069, 0.215, x, 1.503, -2.927],
    [p.rubber, 0.09, 0.067, 0.153, s * 1.147, 1.428, -2.663],
    [[1.14, 0.466, 0.059], 0.029, 0.046, 0.128, s * 1.19, 1.432, -2.674],
  );
  for (const i of [-1, 0, 1]) {
    const lamp = i === 1 ? ([1.01, 0.473, 0.077] as const) : p.lamp;
    const c = x + s * i * 0.159;
    b.turn(
      [c, 1.32, -2.977],
      [0, 0, -1],
      12,
      [
        [0.076, 0, 0, p.rubber],
        [0.077, 0.026, 0.29, p.steel],
        [0.065, 0.047, 0.92, p.edge],
        [0.057, 0.043, 0.94, p.black],
        [0.052, 0.052, 0.63, p.glint],
        [0.04, 0.061, 0.9, lamp],
        [0.023, 0.067, 1, lamp],
      ],
      true,
    );
  }
  for (const z of [-3.067, -3.023]) {
    for (const y of [1.172, 1.471]) b.tube(p.rubber, 0.011, [x - 0.278, y, z], [x + 0.278, y, z]);
  }
  for (let i = -1.5; i < 2; i++) {
    const px = x + i * 0.162;
    b.tube(p.steel, 0.011, [px, 1.172, -3.055], [px, 1.478, -3.055]);
    b.tube(p.steel, 0.009, [px, 1.17, -3.054], [px, 1.154, -2.978]);
  }
  b.tube(p.steel, 0.01, [x - 0.278, 1.268, -3.061], [x + 0.278, 1.268, -3.061]);
}

function bumper(b: BusDetails) {
  b.boxes.push(
    [p.rubber, 2.38, 0.202, 0.26, 0, 0.92, -2.995],
    [p.steel, 1.082, 0.271, 0.317, 0, 0.91, -2.956],
    [p.black, 0.737, 0.256, 0.153, 0, 0.921, -3.062],
    [COAT, 0.794, 0.082, 0.237, 0, 0.734, -2.908],
  );
  b.tube(p.edge, 0.042, [-0.213, 0.92, -3.123], [0.213, 0.92, -3.123], 9);
  for (const s of sides) {
    b.boxes.push(
      [p.black, 0.035, 0.231, 0.021, s * 0.47, 0.917, -3.117],
      [p.edge, 0.058, 0.154, 0.038, s * 0.234, 0.919, -3.125],
    );
    const v: Vec = [s * 0.543, 0.947, -3.151];
    b.tube(p.steel, 0.034, v, [s * 0.452, 0.793, -3.181]);
    b.tube(p.steel, 0.029, [s * 0.452, 0.793, -3.181], [s * 0.373, 0.935, -3.134]);
    b.tube(p.rubber, 0.022, [s * 0.409, 0.865, -3.17], [0, 0.79, -3.164]);
    for (const i of [-1, 1])
      b.boxes.push([p.edge, 0.033, 0.031, 0.023, s * (0.554 + i * 0.072), 0.951, -3.12]);
  }
}

export function carrierFace(b: BusDetails) {
  // Bonnet, raised central spine and sharply sloping windscreen.
  b.panel(
    COAT,
    [-1.126, 1.535, -2.965],
    [1.126, 1.535, -2.965],
    [1.126, 1.748, -1.475],
    [-1.126, 1.748, -1.475],
    [0, 1, 0],
  );
  b.panel(
    LIP,
    [-0.475, 1.577, -2.905],
    [0.475, 1.577, -2.905],
    [0.656, 1.774, -1.487],
    [-0.656, 1.774, -1.487],
    [0, 1, 0],
  );
  b.panel(
    COAT,
    [-0.475, 1.577, -2.905],
    [0.475, 1.577, -2.905],
    [0.51, 1.535, -2.944],
    [-0.51, 1.535, -2.944],
    [0, 1, -1],
  );
  for (const s of sides)
    b.panel(
      COAT,
      [s * 0.475, 1.577, -2.905],
      [s * 0.656, 1.774, -1.487],
      [s * 0.683, 1.74, -1.487],
      [s * 0.51, 1.535, -2.944],
      [s, 1, 0],
    );
  b.boxes.push(
    [COAT, 2.24, 0.558, 0.083, 0, 1.242, -2.914],
    [p.rubber, 1.087, 0.614, 0.084, 0, 1.292, -2.974],
    [p.black, 0.961, 0.527, 0.103, 0, 1.294, -2.99],
    [COAT, 1.08, 0.085, 0.112, 0, 1.592, -2.948],
  );
  for (let i = -4; i <= 4; i++)
    b.boxes.push([p.steel, 0.973, 0.024, 0.044, 0, 1.296 + i * 0.054, -3.043]);
  for (const x of [-0.366, 0, 0.366])
    b.boxes.push([p.rubber, 0.027, 0.552, 0.047, x, 1.296, -3.069]);
  for (const s of sides) {
    b.tube(p.leaf, 0.047, [s * 0.501, 1.032, -3.047], [s * 0.569, 1.595, -3.008], 5);
    b.tube(p.steel, 0.033, [s * 0.492, 1.55, -2.922], [s * 0.646, 1.738, -1.505], 5);
    windscreens(b, s);
    headlights(b, s);
  }
  bumper(b);
}

export function carrierTail(b: BusDetails) {
  b.boxes.push(
    [p.rubber, 2.238, 0.185, 0.217, 0, 0.792, 2.951],
    [p.black, 1.339, 1.506, 0.042, 0, 1.587, 2.921],
    [COAT, 1.27, 1.431, 0.065, 0, 1.588, 2.946],
    [p.forest, 1.018, 0.304, 0.056, 0, 2.061, 2.992],
    [PANE, 0.914, 0.209, 0.043, 0, 2.059, 3.027],
    [p.rubber, 0.451, 0.16, 0.043, 0.353, 1.121, 3.018],
    [p.edge, 0.406, 0.12, 0.028, 0.353, 1.121, 3.052],
    [BRASS, 0.058, 0.135, 0.031, 0.543, 1.121, 3.055],
  );
  for (let i = 0; i < 7; i++)
    b.boxes.push([p.black, 0.026, 0.068, 0.011, 0.197 + i * 0.042, 1.12, 3.071]);
  for (const s of sides) {
    b.boxes.push([p.black, 0.237, 0.504, 0.118, s * 0.905, 1.087, 2.988]);
    for (let i = 0; i < 3; i++) {
      const c = i === 0 ? p.glint : i === 1 ? p.red : BRASS;
      b.turn(
        [s * 0.91, 0.963 + i * 0.124, 3.03],
        [0, 0, 1],
        10,
        [
          [0.069, 0, 0, p.black],
          [0.059, 0.028, 0.33, p.steel],
          [0.051, 0.042, 0.75, c],
          [0.037, 0.048, 1, c],
        ],
        true,
      );
    }
    for (const h of [1.26, 1.79, 2.165])
      b.boxes.push(
        [p.rubber, 0.247, 0.067, 0.076, s * 0.699, h, 2.971],
        [p.steel, 0.143, 0.052, 0.063, s * 0.687, h, 3.009],
      );
    b.tube(p.black, 0.038, [s * 0.436, 0.781, 3.001], [s * 0.436, 0.562, 3.125]);
    b.tube(p.steel, 0.03, [s * 0.462, 1.453, 3.008], [s * 0.462, 1.611, 3.008]);
  }
  b.boxes.push([p.steel, 1.04, 0.056, 0.214, 0, 0.57, 3.068]);
  for (let i = 0; i < 6; i++)
    b.boxes.push([p.rubber, 0.94, 0.013, 0.012, 0, 0.602, 2.998 + 0.028 * i]);
  for (const x of [-0.207, 0.207]) b.tube(p.forest, 0.025, [x, 1.322, 3.04], [x, 2.49, 2.955]);
  for (let i = 0; i < 5; i++)
    b.tube(
      p.steel,
      0.019,
      [-0.207, 1.38 + i * 0.238, 3.041 - i * 0.017],
      [0.207, 1.38 + i * 0.238, 3.041 - i * 0.017],
    );
}
