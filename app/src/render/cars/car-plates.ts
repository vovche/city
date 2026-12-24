// The number plates of the game, «ГЕРОЙ 01» … «ГЕРОЙ 09»: no registration looks like that.
import { PLATE_COUNT } from './car-format';

/** Plates side by side in the picture; the shader finds a plate by the same numbers. */
export const PLATE_COLUMNS = 3;
export const PLATE_ROWS = Math.ceil(PLATE_COUNT / PLATE_COLUMNS);
/** Width of a plate over its height. */
const SHAPE = 4.64;

/** `side`: width of the picture, pixels. */
export function drawPlates(side: number): ImageBitmap {
  const width = Math.floor(side / PLATE_COLUMNS);
  const height = Math.round(width / SHAPE);
  const canvas = new OffscreenCanvas(width * PLATE_COLUMNS, height * PLATE_ROWS);
  const pen = canvas.getContext('2d')!;
  pen.textBaseline = 'middle';
  pen.textAlign = 'center';
  for (let i = 0; i < PLATE_COUNT; i++) {
    const x = (i % PLATE_COLUMNS) * width;
    const y = Math.floor(i / PLATE_COLUMNS) * height;
    const line = height * 0.045;
    pen.fillStyle = '#15171a';
    pen.fillRect(x, y, width, height);
    pen.fillStyle = '#eceeed';
    pen.fillRect(x + line, y + line, width - line * 2, height - line * 2);
    const flag = height * 0.42;
    pen.fillStyle = '#2561c4';
    pen.fillRect(x + line, y + line, flag, height / 2 - line);
    pen.fillStyle = '#f6cf2b';
    pen.fillRect(x + line, y + height / 2, flag, height / 2 - line);
    pen.fillStyle = '#15171a';
    pen.font = `700 ${Math.round(height * 0.72)}px "Roboto Condensed", "Arial Narrow", Arial, sans-serif`;
    const middle = x + line + flag + (width - line * 2 - flag) / 2;
    pen.fillText(`ГЕРОЙ 0${i + 1}`, middle, y + height * 0.54, width - flag - line * 6);
  }
  return canvas.transferToImageBitmap();
}
