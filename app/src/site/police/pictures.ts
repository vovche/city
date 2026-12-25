// The station's painted pictures on one canvas: door signs, notices, the height chart. No emblems,
// no portraits.
import { createAtlas, type Painter, type Region } from '../cathedral/atlas';

const FONT = 'system-ui, sans-serif';
const fill = (ctx: CanvasRenderingContext2D, color: string, w: number, h: number): void => {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
};
const line = (
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  maxWidth?: number,
): void => {
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y, maxWidth);
};
const sign =
  (text: string, ground = '#1d3a7a'): Painter =>
  (ctx, w, h) => {
    fill(ctx, ground, w, h);
    ctx.strokeStyle = '#f2f2ea';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    line(ctx, text, w / 2, h / 2, h * 0.45, '#f2f2ea', w - 50);
  };
const notice =
  (title: string, rows: readonly string[]): Painter =>
  (ctx, w, h) => {
    fill(ctx, '#9a7350', w, h);
    ctx.fillStyle = '#f4f1e6';
    ctx.fillRect(16, 16, w - 32, h - 32);
    line(ctx, title, w / 2, 60, 36, '#1d3a7a', w - 60);
    rows.forEach((row, i) => line(ctx, row, w / 2, 130 + i * 56, 26, '#2c2c30', w - 60));
  };
/** Marks of height from 1.0 to 2.0 m over a plate of 1.6 × 2.4 m that starts at the floor. */
const chart: Painter = (ctx, w, h) => {
  fill(ctx, '#d8d8d0', w, h);
  for (let cm = 100; cm <= 200; cm += 10) {
    const y = h - (cm / 240) * h;
    ctx.fillStyle = '#33343a';
    ctx.fillRect(0, y, cm % 50 === 0 ? w : w * 0.25, 4);
    line(ctx, String(cm), w - 50, y - 20, 28, '#33343a');
  }
};
const clock: Painter = (ctx, w, h) => {
  fill(ctx, '#f4f1e6', w, h);
  ctx.strokeStyle = '#22242a';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.2);
  ctx.lineTo(w / 2, h / 2);
  ctx.lineTo(w * 0.74, h * 0.58);
  ctx.stroke();
};

export interface Pictures {
  white: Region;
  police: Region;
  duty: Region;
  processing: Region;
  private: Region;
  cells: Region[];
  rules: Region;
  info: Region;
  chart: Region;
  clock: Region;
}

export function paintPictures(ctx: CanvasRenderingContext2D, pixels: number): Pictures {
  const atlas = createAtlas(ctx, pixels);
  return {
    white: atlas.add(64, 64, (c, w, h) => fill(c, '#ffffff', w, h)),
    police: atlas.add(1024, 256, sign('ПОЛІЦІЯ')),
    duty: atlas.add(768, 192, sign('ЧЕРГОВИЙ')),
    processing: atlas.add(768, 192, sign('ОФОРМЛЕННЯ')),
    private: atlas.add(768, 192, sign('СТОРОННІМ ВХІД ЗАБОРОНЕНО', '#7a2a24')),
    cells: [1, 2, 3, 4].map(i => atlas.add(384, 128, sign(`КАМЕРА ${i}`, '#33363d'))),
    rules: atlas.add(
      512,
      400,
      notice('Права затриманого', [
        'знати, за що затримали',
        'мати захисника',
        'повідомити рідних',
        'отримати їжу та воду',
      ]),
    ),
    info: atlas.add(
      512,
      400,
      notice('Увага!', [
        'Переходьте на зелене світло',
        'Не залишайте речі без нагляду',
        'Екстрений виклик — 102',
      ]),
    ),
    chart: atlas.add(384, 576, chart),
    clock: atlas.add(256, 256, clock),
  };
}
