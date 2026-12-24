// Number plates of the game, «ГЕРОЙ 01» … «ГЕРОЙ 09» after its name «Місто-герой»: no registration
// looks like that. They are drawn with a small stroke font, because no font file may ship.
import { blank, type Pixels } from './image';
import { distanceToLine, type Point } from './picture-tools';

type Stroke = readonly Point[];

/** Strokes in a 4 × 7 cell, y down. */
const GLYPHS: Record<string, Stroke[]> = {
  0: [
    [
      [1, 0],
      [3, 0],
      [4, 1],
      [4, 6],
      [3, 7],
      [1, 7],
      [0, 6],
      [0, 1],
      [1, 0],
    ],
  ],
  1: [
    [
      [1, 1.4],
      [2.6, 0],
      [2.6, 7],
    ],
  ],
  2: [
    [
      [0, 1.2],
      [1, 0],
      [3, 0],
      [4, 1],
      [4, 2.4],
      [0, 7],
      [4, 7],
    ],
  ],
  3: [
    [
      [0, 0],
      [4, 0],
      [2, 3],
      [3.2, 3.2],
      [4, 4.2],
      [4, 6],
      [3, 7],
      [1, 7],
      [0, 6],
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
  5: [
    [
      [4, 0],
      [0.4, 0],
      [0.2, 3],
      [3, 2.8],
      [4, 3.8],
      [4, 6],
      [3, 7],
      [1, 7],
      [0, 6],
    ],
  ],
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
  7: [
    [
      [0, 0],
      [4, 0],
      [1.4, 7],
    ],
  ],
  8: [
    [
      [1, 0],
      [3, 0],
      [3.8, 1],
      [3.8, 2.4],
      [3, 3.3],
      [1, 3.3],
      [0.2, 2.4],
      [0.2, 1],
      [1, 0],
    ],
    [
      [1, 3.3],
      [0, 4.4],
      [0, 6],
      [1, 7],
      [3, 7],
      [4, 6],
      [4, 4.4],
      [3, 3.3],
    ],
  ],
  9: [
    [
      [0.6, 7],
      [3.6, 3.6],
      [4, 2.4],
      [4, 1],
      [3, 0],
      [1, 0],
      [0, 1],
      [0, 2.6],
      [1, 3.6],
      [3.4, 3.4],
    ],
  ],
  Г: [
    [
      [0, 7],
      [0, 0],
      [4, 0],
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
  Р: [
    [
      [0, 7],
      [0, 0],
      [3, 0],
      [4, 1],
      [4, 2.8],
      [3, 3.8],
      [0, 3.8],
    ],
  ],
  О: [
    [
      [1, 0],
      [3, 0],
      [4, 1],
      [4, 6],
      [3, 7],
      [1, 7],
      [0, 6],
      [0, 1],
      [1, 0],
    ],
  ],
  Й: [
    [
      [0, 1.4],
      [0, 7],
      [4, 1.4],
      [4, 7],
    ],
    [
      [1, -0.5],
      [2, 0],
      [3, -0.5],
    ],
  ],
};
const GLYPH_ADVANCE = 5.4;
const SPACE_ADVANCE = 2.6;
const GLYPH_WIDTH = 4;
const GLYPH_HEIGHT = 7;
const CELL_PX = 5;
const STROKE_PX = 2.3;
const FLAG_WIDTH_PX = 24;
const BORDER_PX = 3;

export const PLATE_WIDTH_PX = 256;
export const PLATE_HEIGHT_PX = 56;
/** Real size of a plate, m. */
export const PLATE_WIDTH_M = 0.52;
export const PLATE_HEIGHT_M = 0.114;

const advanceOf = (letter: string): number => (letter === ' ' ? SPACE_ADVANCE : GLYPH_ADVANCE);

/** Strokes of the text in plate pixels, in the middle of the space beside the flag. */
function textLines(text: string): [Point, Point][] {
  const letters = [...text];
  const cells = letters.reduce(
    (sum, letter) => sum + advanceOf(letter),
    GLYPH_WIDTH - GLYPH_ADVANCE,
  );
  const top = (PLATE_HEIGHT_PX - GLYPH_HEIGHT * CELL_PX) / 2;
  let pen = (FLAG_WIDTH_PX + PLATE_WIDTH_PX - BORDER_PX - cells * CELL_PX) / 2;
  if (pen < FLAG_WIDTH_PX + STROKE_PX * 2) throw new Error(`no room for «${text}» on a plate`);
  return letters.flatMap(letter => {
    const strokes = letter === ' ' ? [] : GLYPHS[letter];
    if (!strokes) throw new Error(`no glyph for «${letter}»`);
    const left = pen;
    pen += advanceOf(letter) * CELL_PX;
    const place = ([x, y]: Point): Point => [left + x * CELL_PX, top + y * CELL_PX];
    return strokes.flatMap(stroke =>
      stroke.slice(1).map((to, i): [Point, Point] => [place(stroke[i]!), place(to)]),
    );
  });
}

export function drawPlate(text: string, alpha: number): Pixels {
  const plate = blank(PLATE_WIDTH_PX, PLATE_HEIGHT_PX, [236, 238, 240, alpha]);
  const lines = textLines(text);
  for (let y = 0; y < plate.height; y++)
    for (let x = 0; x < plate.width; x++) {
      const at = (y * plate.width + x) * 4;
      const edge = Math.min(x, y, plate.width - 1 - x, plate.height - 1 - y);
      if (edge < BORDER_PX) plate.data.set([24, 26, 32], at);
      else if (x < FLAG_WIDTH_PX)
        plate.data.set(y < plate.height / 2 ? [38, 98, 200] : [246, 208, 40], at);
      else {
        const nearest = Math.min(...lines.map(ends => distanceToLine([x + 0.5, y + 0.5], ...ends)));
        const ink = Math.min(1, Math.max(0, STROKE_PX + 0.5 - nearest));
        for (let c = 0; c < 3; c++) plate.data[at + c]! *= 1 - ink * 0.92;
      }
    }
  return plate;
}
