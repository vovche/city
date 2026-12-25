// Carved ornament in paint: white stucco and gilding.
import { seeded, type Painter } from './atlas';
import { disc, fill, line, type Ctx } from './paint-decor';

/** A curl of carved ornament: thick stroke, light above, shade below. */
function scroll(ctx: Ctx, x: number, y: number, r: number, turn: number, tones: string[]): void {
  const [shade, body, light] = tones as [string, string, string];
  const path = (dx: number, dy: number): void => {
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 3 * turn;
      const k = r * (1 - (i / 40) * 0.78);
      const px = x + Math.cos(a) * k + dx;
      const py = y + Math.sin(a) * k + dy;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.lineWidth = r * 0.3;
  ctx.strokeStyle = shade;
  path(r * 0.08, r * 0.1);
  ctx.strokeStyle = body;
  path(0, 0);
  ctx.lineWidth = r * 0.1;
  ctx.strokeStyle = light;
  path(-r * 0.05, -r * 0.07);
}

export const STUCCO = ['#8f8c86', '#e4e1da', '#fdfcf8'];
const GOLD = ['#6d4a10', '#d3a43c', '#ffe9a3'];

/** White Rococo stucco: a shell in a crest of mirrored curls, on nothing. */
export const crest: Painter = (ctx, w, h) => {
  const random = seeded(11);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const x = w / 2 + side * w * (0.07 + t * 0.38);
      const y = h * (0.36 + t * 0.44) + (random() - 0.5) * h * 0.1;
      scroll(ctx, x, y, h * (0.25 - t * 0.14), side * (i % 2 ? 1 : -1), STUCCO);
      scroll(ctx, x, y + h * 0.16 * (1 - t), h * (0.13 - t * 0.06), -side, STUCCO);
    }
  }
  disc(ctx, w / 2 + 6, h * 0.4 + 8, h * 0.22, STUCCO[0]!);
  disc(ctx, w / 2, h * 0.4, h * 0.22, STUCCO[1]!);
  for (let i = -4; i <= 4; i++) {
    ctx.strokeStyle = STUCCO[0]!;
    ctx.lineWidth = h * 0.015;
    line(ctx, w / 2, h * 0.58, w / 2 + i * h * 0.045, h * 0.22 + Math.abs(i) * h * 0.012);
  }
  for (const side of [-1, 1]) scroll(ctx, w / 2 + side * h * 0.1, h * 0.12, h * 0.11, side, STUCCO);
};

/** The relief of an archangel with sword and wings, standing on clouds. */
export const archangel: Painter = (ctx, w, h) => {
  const [shade, body, light] = STUCCO as [string, string, string];
  const raised = (draw: () => void): void => {
    ctx.save();
    ctx.shadowColor = 'rgba(60,55,45,.55)';
    ctx.shadowOffsetX = w * 0.012;
    ctx.shadowOffsetY = w * 0.018;
    draw();
    ctx.restore();
  };
  const blob = (points: readonly number[], color: string): void => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0]! * w, points[1]! * h);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]! * w, points[i + 1]! * h);
    ctx.fill();
  };
  for (const side of [-1, 1]) {
    const x = (dx: number): number => 0.5 + side * dx;
    for (let i = 0; i < 6; i++)
      raised(() =>
        blob(
          [
            x(0.08),
            0.24,
            x(0.45 - i * 0.035),
            0.03 + i * 0.05,
            x(0.42 - i * 0.04),
            0.12 + i * 0.06,
            x(0.1),
            0.36,
          ],
          i % 2 ? body : light,
        ),
      );
  }
  raised(() =>
    blob([0.4, 0.22, 0.6, 0.22, 0.68, 0.62, 0.55, 0.58, 0.52, 0.68, 0.46, 0.58, 0.32, 0.63], body),
  );
  for (let i = -3; i <= 3; i++) {
    ctx.strokeStyle = shade;
    ctx.lineWidth = w * 0.008;
    line(ctx, w * (0.5 + i * 0.018), h * 0.4, w * (0.5 + i * 0.045), h * 0.6);
  }
  raised(() => disc(ctx, w * 0.5, h * 0.16, w * 0.065, light));
  raised(() => blob([0.27, 0.05, 0.3, 0.04, 0.4, 0.32, 0.37, 0.33], light));
  raised(() => blob([0.34, 0.28, 0.44, 0.24, 0.43, 0.3, 0.36, 0.34], body));
  const random = seeded(3);
  for (let i = 0; i < 26; i++)
    raised(() =>
      disc(
        ctx,
        w * (0.22 + random() * 0.56),
        h * (0.7 + random() * 0.2),
        w * (0.05 + random() * 0.05),
        i % 3 ? body : light,
      ),
    );
  fill(ctx, shade, w * 0.487, h * 0.74, w * 0.026, h * 0.17);
  fill(ctx, shade, w * 0.43, h * 0.79, w * 0.14, h * 0.018);
};

/** Gold lattice and curls between the icons of the iconostasis. */
export const ornament: Painter = (ctx, w, h) => {
  fill(ctx, '#f1ead6', 0, 0, w, h);
  ctx.strokeStyle = '#cda23f';
  ctx.lineWidth = 4;
  for (let x = -h; x < w; x += h / 3) {
    line(ctx, x, 0, x + h, h);
    line(ctx, x + h, 0, x, h);
  }
  for (let x = h / 2; x < w; x += h)
    for (const side of [-1, 1]) scroll(ctx, x + side * h * 0.2, h / 2, h * 0.25, side, GOLD);
  fill(ctx, '#c79a35', 0, 0, w, h * 0.09);
  fill(ctx, '#c79a35', 0, h * 0.91, w, h * 0.09);
};

/** The royal doors: openwork gold over red, with six round pictures. */
export const royalDoors =
  (round: (ctx: Ctx, x: number, y: number, r: number, i: number) => void): Painter =>
  (ctx, w, h) => {
    fill(ctx, '#7c1a18', 0, 0, w, h);
    for (let y = h * 0.06; y < h; y += h * 0.085)
      for (let x = w * 0.09; x < w; x += w * 0.16)
        scroll(ctx, x, y, w * 0.075, x < w / 2 ? 1 : -1, GOLD);
    ctx.strokeStyle = GOLD[1]!;
    ctx.lineWidth = w * 0.045;
    ctx.strokeRect(0, 0, w, h);
    line(ctx, w / 2, 0, w / 2, h);
    for (let i = 0; i < 6; i++)
      round(ctx, w * (i % 2 ? 0.74 : 0.26), h * (0.2 + Math.floor(i / 2) * 0.29), w * 0.16, i);
  };
