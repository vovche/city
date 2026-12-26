// The registration plate of the player's car in the Ukrainian style, drawn with a stroke font.
import { blank, type Pixels } from '../image';
import { distanceToLine, type Point } from '../picture-tools';

type Strokes = Point[][];
/** Strokes in a 4 × 7 cell, y down. */
const ring: Point[] = [
  [1, 0],
  [3, 0],
  [4, 1],
  [4, 6],
  [3, 7],
  [1, 7],
  [0, 6],
  [0, 1],
  [1, 0],
];
const GLYPHS: Record<string, Strokes> = {
  В: [
    [
      [0, 7],
      [0, 0],
      [3, 0],
      [4, 1],
      [4, 2.5],
      [3, 3.4],
      [0, 3.4],
    ],
    [
      [3, 3.4],
      [4, 4.4],
      [4, 6],
      [3, 7],
      [0, 7],
    ],
  ],
  М: [
    [
      [0, 7],
      [0, 0],
      [2, 3.6],
      [4, 0],
      [4, 7],
    ],
  ],
  Е: [
    [
      [4, 0],
      [0, 0],
      [0, 7],
      [4, 7],
    ],
    [
      [0, 3.4],
      [3.2, 3.4],
    ],
  ],
  О: [ring],
  6: [
    [
      [3.4, 0],
      [0.4, 3.4],
      [0, 4.6],
      [0, 6],
      [1, 7],
      [3, 7],
      [4, 6],
      [4, 4.4],
      [3, 3.4],
      [0.6, 3.6],
    ],
  ],
  1: [
    [
      [1, 1.4],
      [2.6, 0],
      [2.6, 7],
    ],
  ],
  4: [
    [
      [3, 7],
      [3, 0],
      [0, 4.8],
      [4, 4.8],
    ],
  ],
  U: [
    [
      [0, 0],
      [0, 6],
      [1, 7],
      [3, 7],
      [4, 6],
      [4, 0],
    ],
  ],
  A: [
    [
      [0, 7],
      [2, 0],
      [4, 7],
    ],
    [
      [0.8, 4.6],
      [3.2, 4.6],
    ],
  ],
};

const INK: readonly number[] = [18, 20, 26, 255];

function write(
  plate: Pixels,
  text: string,
  left: number,
  top: number,
  cell: number,
  colour: readonly number[],
  /** Width of a cell; letters are condensed when it is less than its height. */
  wide = cell,
): void {
  let pen = left;
  for (const letter of text) {
    if (letter === ' ') {
      pen += wide * 2.2;
      continue;
    }
    const strokes = GLYPHS[letter];
    if (!strokes) throw new Error(`no glyph for «${letter}»`);
    const lines = strokes.flatMap(stroke =>
      stroke.slice(1).map((to, i): [Point, Point] => {
        const place = ([x, y]: Point): Point => [pen + x * wide, top + y * cell];
        return [place(stroke[i]!), place(to)];
      }),
    );
    for (let y = Math.floor(top - cell); y < top + 8 * cell; y++)
      for (let x = Math.floor(pen - cell); x < pen + 5 * wide; x++) {
        const near = Math.min(...lines.map(ends => distanceToLine([x + 0.5, y + 0.5], ...ends)));
        const ink = Math.min(1, Math.max(0, cell * 0.45 + 0.5 - near));
        const at = (y * plate.width + x) * 4;
        for (let c = 0; c < 3; c++)
          plate.data[at + c] = plate.data[at + c]! * (1 - ink) + colour[c]! * ink;
      }
    pen += wide * 5.4;
  }
}

export const OWN_PLATE_PX = { width: 384, height: 86 };

export function drawOwnPlate(text: string, alpha: number): Pixels {
  const { width, height } = OWN_PLATE_PX;
  const plate = blank(width, height, [250, 251, 252, alpha]);
  const paint = (x0: number, x1: number, y0: number, y1: number, rgb: readonly number[]): void => {
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) plate.data.set(rgb, (y * width + x) * 4);
  };
  // The frame, then the blue field with the flag.
  paint(0, width, 0, 4, INK.slice(0, 3));
  paint(0, width, height - 4, height, INK.slice(0, 3));
  paint(0, 4, 0, height, INK.slice(0, 3));
  paint(width - 4, width, 0, height, INK.slice(0, 3));
  paint(4, 46, 4, height - 4, [24, 72, 168]);
  paint(12, 38, 16, 29, [38, 120, 220]);
  paint(12, 38, 29, 42, [246, 208, 40]);
  write(plate, 'UA', 14, 52, 3.2, [245, 245, 245]);
  // Condensed letters, tall enough to read from the chase camera.
  write(plate, text, 60, 13, 8.6, INK, 6.3);
  return plate;
}
