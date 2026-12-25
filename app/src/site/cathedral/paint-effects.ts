// The painted sky of the narthex, the glow of flames and the shafts of light.
import { seeded, type Painter } from './atlas';
import { disc, fill, type Ctx } from './paint-decor';

/** The painted ceiling of the narthex: clouds in a pale sky and two angels holding a picture. */
export const skyCeiling: Painter = (ctx, w, h) => {
  fill(ctx, '#a9c9cf', 0, 0, w, h);
  const random = seeded(31);
  // Banks of cloud, each a heap of soft puffs, thickest towards the edges.
  for (let bank = 0; bank < 40; bank++) {
    const side = random() < 0.5 ? -1 : 1;
    const cx = w / 2 + side * w * (0.12 + random() * 0.34);
    const cy = h * (random() < 0.5 ? 0.12 + random() * 0.2 : 0.7 + random() * 0.2);
    for (let i = 0; i < 14; i++) {
      const [x, y] = [cx + (random() - 0.5) * 120, cy + (random() - 0.5) * 36];
      const r = 10 + random() * 24;
      const puff = ctx.createRadialGradient(x, y - r * 0.3, 1, x, y, r);
      puff.addColorStop(0, 'rgba(255,246,232,.75)');
      puff.addColorStop(1, 'rgba(236,208,196,0)');
      disc(ctx, x, y, r, puff as unknown as string);
    }
  }
  for (const side of [-1, 1]) angel(ctx, w / 2 + side * w * 0.15, h * 0.52, h * 0.34, -side);
  ctx.fillStyle = '#d0a03e';
  ctx.fillRect(w * 0.455, h * 0.34, w * 0.09, h * 0.24);
  fill(ctx, '#7c2a24', w * 0.468, h * 0.362, w * 0.064, h * 0.196);
  disc(ctx, w / 2, h * 0.43, w * 0.024, '#e8bd4c');
  disc(ctx, w / 2, h * 0.437, w * 0.015, '#dfae84');
  ctx.fillStyle = '#2f4a7a';
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.45);
  ctx.lineTo(w * 0.525, h * 0.555);
  ctx.lineTo(w * 0.475, h * 0.555);
  ctx.fill();
};

/** A flying angel, `size` long, who reaches towards `reach` (1 = right). */
function angel(ctx: Ctx, x: number, y: number, size: number, reach: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(reach, 1);
  const s = size / 100;
  const curve = (color: string, ...p: number[]): void => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(p[0]! * s, p[1]! * s);
    for (let i = 2; i < p.length; i += 4)
      ctx.quadraticCurveTo(p[i]! * s, p[i + 1]! * s, p[i + 2]! * s, p[i + 3]! * s);
    ctx.fill();
  };
  // Wings: long feathers fanned upwards from the shoulders.
  for (let i = 0; i < 7; i++)
    curve(
      i % 2 ? '#b98f68' : '#dcc09a',
      0,
      -10,
      -30 - i * 6,
      -75 + i * 9,
      -75 + i * 5,
      -62 + i * 13,
      -35,
      -22 + i * 3,
      -2,
      -2,
    );
  // The robe streams behind.
  const robe = reach > 0 ? '#a8505c' : '#4f8468';
  curve(robe, 8, -14, -10, -8, -46, 16, -82, 22, -92, 42, -50, 46, -20, 30, 10, 20, 16, -6);
  curve('#e9d9b4', 6, -6, -12, 6, -44, 30, -30, 34, 0, 18, 16, 6, 14, -6);
  // Arm and hand towards the picture, head with its halo.
  curve('#dfae84', 8, -8, 22, -4, 40, -16, 42, -10, 20, 6, 10, 2, 6, -2);
  disc(ctx, 16 * s, -24 * s, 14 * s, '#e8bd4c');
  disc(ctx, 16 * s, -23 * s, 9 * s, '#6b4424');
  disc(ctx, 18 * s, -21 * s, 7 * s, '#e3b48a');
  ctx.restore();
}

/** A soft round light, for flames and lamps (drawn additively). */
export const halo: Painter = (ctx, w, h) => {
  const light = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  light.addColorStop(0, 'rgba(255,255,255,1)');
  light.addColorStop(0.18, 'rgba(255,255,255,.55)');
  light.addColorStop(1, 'rgba(255,255,255,0)');
  fill(ctx, light as unknown as string, 0, 0, w, h);
};

/** A shaft of light from a window: bright at the top, gone at the floor. */
export const shaft: Painter = (ctx, w, h) => {
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const across = Math.sin((Math.PI * x) / (w - 1)) ** 2;
      const along = Math.min(1, y / (h * 0.12)) * (1 - y / h) ** 1.3;
      const i = (y * w + x) * 4;
      image.data.set([255, 255, 255, Math.round(255 * across * along)], i);
    }
  // putImageData ignores the canvas transform: draw it through a canvas of its own.
  const own = document.createElement('canvas');
  own.width = w;
  own.height = h;
  own.getContext('2d')!.putImageData(image, 0, 0);
  ctx.drawImage(own, 0, 0);
};
