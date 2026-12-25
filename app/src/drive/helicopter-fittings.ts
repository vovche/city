// What is bolted to the hull: skids, mast, engine hump, fins, the cabin interior, the pilot and
// the lights.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { LIVERY } from './helicopter-hull';
import { ball, box, plate, tube, type Rgb } from './helicopter-parts';

const METAL: Rgb = [0.5, 0.54, 0.58];
const SEAT: Rgb = [0.55, 0.16, 0.08];
const SKIN: Rgb = [0.93, 0.7, 0.55];
const SHIRT: Rgb = [0.16, 0.5, 0.28];
const SCREEN: Rgb = [0.3, 0.85, 0.75];

/** Two skids with upturned toes on curved cross tubes. */
export function skids(scene: Scene): Mesh[] {
  const parts: Mesh[] = [];
  for (const side of [-1, 1]) {
    const x = side * 0.98;
    parts.push(
      tube(
        scene,
        [
          [x, 0.46, -2.15],
          [x, 0.19, -1.9],
          [x, 0.08, -1.55],
          [x, 0.08, 1.7],
        ],
        0.07,
        LIVERY.dark,
        6,
      ),
    );
    for (const z of [-0.95, 0.85])
      parts.push(
        tube(
          scene,
          [
            [x, 0.1, z],
            [side * 0.86, 0.55, z],
            [side * 0.55, 0.95, z],
          ],
          0.05,
          METAL,
        ),
      );
    // Step for climbing in.
    parts.push(box(scene, [0.22, 0.05, 0.7], [side * 0.99, 0.34, -0.4], LIVERY.yellow));
    parts.push(box(scene, [0.04, 0.04, 0.05], [side * 0.97, 1.75, 0.28], LIVERY.dark));
  }
  return parts;
}

/** Engine hump, exhaust, mast with its swashplate, tail fins and the antenna. */
export function topAndTail(scene: Scene): Mesh[] {
  const parts: Mesh[] = [
    ball(scene, [1.0, 0.56, 1.9], [0, 2.7, 0.35], LIVERY.blue, 8),
    ball(scene, [0.62, 0.36, 0.6], [0, 2.86, 0.0], LIVERY.white, 6),
    tube(
      scene,
      [
        [0, 2.7, -0.15],
        [0, 3.28, -0.15],
      ],
      0.075,
      METAL,
      8,
    ),
    tube(
      scene,
      [
        [0, 3.02, -0.15],
        [0, 3.08, -0.15],
      ],
      0.19,
      LIVERY.dark,
      10,
    ),
    tube(
      scene,
      [
        [0.22, 2.75, 1.0],
        [0.26, 2.82, 1.45],
      ],
      0.09,
      LIVERY.dark,
      8,
    ),
    // Vertical fin above and below the boom.
    plate(
      scene,
      [
        [2.18, 4.55],
        [3.25, 5.28],
        [3.25, 5.62],
        [2.15, 5.3],
      ],
      0,
      0.09,
      LIVERY.yellow,
    ),
    plate(
      scene,
      [
        [2.1, 4.65],
        [2.1, 5.2],
        [1.55, 5.38],
        [1.55, 5.14],
      ],
      0,
      0.08,
      LIVERY.blue,
    ),
    box(scene, [2.0, 0.06, 0.42], [0, 2.05, 3.85], LIVERY.blue),
    box(scene, [0.07, 0.5, 0.46], [-1.02, 2.12, 3.9], LIVERY.yellow),
    box(scene, [0.07, 0.5, 0.46], [1.02, 2.12, 3.9], LIVERY.yellow),
    box(scene, [0.16, 0.14, 0.14], [0.14, 2.15, 4.98], METAL),
    tube(
      scene,
      [
        [0, 2.2, 3.0],
        [0, 2.62, 3.16],
      ],
      0.012,
      LIVERY.dark,
      3,
    ),
  ];
  return parts;
}

/** Floor, seats, instrument panel and the stick, seen through the glass. */
export function interior(scene: Scene): Mesh[] {
  const parts: Mesh[] = [
    box(scene, [1.35, 0.06, 2.1], [0, 1.12, -0.75], LIVERY.dark),
    box(scene, [1.05, 0.42, 0.2], [0, 1.5, -1.82], LIVERY.dark),
    box(scene, [1.1, 0.07, 0.34], [0, 1.72, -1.8], LIVERY.dark),
    box(scene, [0.34, 0.2, 0.03], [-0.27, 1.55, -1.71], SCREEN),
    box(scene, [0.34, 0.2, 0.03], [0.27, 1.55, -1.71], SCREEN),
    box(scene, [0.12, 0.12, 0.03], [0, 1.45, -1.71], LIVERY.yellow),
    // Rear bench.
    box(scene, [1.45, 0.14, 0.44], [0, 1.4, 0.25], SEAT),
    box(scene, [1.45, 0.72, 0.14], [0, 1.8, 0.52], SEAT),
  ];
  for (const x of [-0.37, 0.37]) {
    parts.push(box(scene, [0.46, 0.12, 0.46], [x, 1.38, -0.95], SEAT));
    parts.push(box(scene, [0.46, 0.74, 0.12], [x, 1.76, -0.68], SEAT));
    parts.push(box(scene, [0.3, 0.26, 0.3], [x, 1.23, -0.95], LIVERY.dark));
    parts.push(
      tube(
        scene,
        [
          [x, 1.15, -1.4],
          [x, 1.62, -1.32],
        ],
        0.025,
        METAL,
      ),
    );
  }
  return parts;
}

/** A friendly pilot in the right seat with a headset. */
export function pilotFigure(scene: Scene): Mesh[] {
  const x = 0.37;
  const parts: Mesh[] = [
    ball(scene, [0.44, 0.62, 0.32], [x, 1.76, -0.9], SHIRT, 8),
    ball(scene, [0.3, 0.32, 0.3], [x, 2.2, -0.95], SKIN, 8),
    ball(scene, [0.34, 0.22, 0.34], [x, 2.31, -0.93], LIVERY.yellow, 8),
    ball(scene, [0.09, 0.14, 0.12], [x - 0.16, 2.19, -0.93], LIVERY.dark, 4),
    ball(scene, [0.09, 0.14, 0.12], [x + 0.16, 2.19, -0.93], LIVERY.dark, 4),
    ball(scene, [0.04, 0.04, 0.03], [x - 0.06, 2.22, -1.1], LIVERY.dark, 3),
    ball(scene, [0.04, 0.04, 0.03], [x + 0.06, 2.22, -1.1], LIVERY.dark, 3),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      tube(
        scene,
        [
          [x + side * 0.2, 1.93, -0.92],
          [x + side * 0.22, 1.66, -1.08],
          [x + side * 0.05, 1.64, -1.3],
        ],
        0.055,
        SHIRT,
      ),
      tube(
        scene,
        [
          [x + side * 0.12, 1.5, -0.95],
          [x + side * 0.13, 1.48, -1.35],
          [x + side * 0.13, 1.18, -1.48],
        ],
        0.08,
        LIVERY.dark,
      ),
    );
  }
  return parts;
}

/** Glowing lamps: red left, green right, white tail, red beacon and the landing light. */
export function lamps(scene: Scene): Mesh[] {
  return [
    ball(scene, [0.12, 0.12, 0.16], [-1.08, 2.1, 3.7], [1, 0.1, 0.05], 4),
    ball(scene, [0.12, 0.12, 0.16], [1.08, 2.1, 3.7], [0.05, 0.9, 0.2], 4),
    ball(scene, [0.1, 0.1, 0.1], [0, 2.15, 5.34], [1, 1, 0.95], 4),
    ball(scene, [0.14, 0.14, 0.14], [0, 3.31, 5.45], [1, 0.12, 0.05], 4),
    ball(scene, [0.24, 0.14, 0.2], [0, 1.02, -1.95], [1, 0.95, 0.7], 5),
  ];
}
