// Stone slabs everywhere, a band of small patterned tiles down the middle, carpets and the raised
// step before the iconostasis.
import type { Builder, Paint } from './builder';
import type { Zone } from './light';
import type { Pictures } from './pictures';
import { NARTHEX, NAVE_U, OPENINGS, PASSAGES, type Rect } from './plan';
import { RED } from './palette';
import { limitV } from './vaults';

const SLAB_M = 2;

/** Lays a picture over a rectangle in square pieces of `size` metres. */
export function pave(
  builder: Builder,
  rect: Rect,
  paint: Paint,
  size: number,
  y = 0,
  clip: (u: number, v: number) => number = (_, v) => v,
): void {
  const first = (x: number): number => Math.floor(x / size) * size;
  for (let u = first(rect.u0); u < rect.u1 - 1e-6; u += size)
    for (let v = first(rect.v0); v < rect.v1 - 1e-6; v += size) {
      const [a, b] = [Math.max(u, rect.u0), Math.min(u + size, rect.u1)];
      const [c, d] = [Math.max(v, rect.v0), Math.min(v + size, rect.v1)];
      builder.sheet(
        (s, t) => {
          const pu = a + (b - a) * s;
          const pv = clip(pu, d + (c - d) * t);
          return { p: [pu, y, pv], n: [0, 1, 0], uv: [(pu - u) / size, (v + size - pv) / size] };
        },
        2,
        2,
        paint,
      );
    }
}

export function floors(builder: Builder, pictures: Pictures): void {
  const slabs: Paint = { color: [0.8, 0.79, 0.76], region: pictures.slabs, gloss: 0.12 };
  const tiles: Paint = { color: [0.88, 0.86, 0.82], region: pictures.tiles, gloss: 0.12 };
  const carpet: Paint = { color: [0.95, 0.92, 0.9], region: pictures.carpet };
  const clip = (u: number, v: number): number => Math.max(-limitV(u), Math.min(limitV(u), v));
  const room = (zone: Zone, rect: Rect): void => {
    builder.room(zone);
    pave(builder, rect, slabs, SLAB_M);
  };
  room('narthex', NARTHEX);
  for (const o of OPENINGS)
    room('narthex', { u0: NARTHEX.u1, u1: -NAVE_U, v0: o.v - o.half, v1: o.v + o.half });
  for (const passage of PASSAGES) room('passage', passage);
  builder.room('nave');
  const aisle = 1.6;
  for (const [v0, v1] of [
    [-12, -aisle],
    [aisle, 12],
  ] as const)
    pave(builder, { u0: -NAVE_U, u1: NAVE_U, v0, v1 }, slabs, SLAB_M, 0, clip);
  pave(builder, { u0: -NAVE_U, u1: NAVE_U, v0: -aisle, v1: aisle }, tiles, 1.6);
  // Two rugs, each with the whole picture stretched over it.
  for (const [u0, u1, half] of [
    [-6.5, -0.5, 1.15],
    [3.8, 8.6, 2.1],
  ] as const)
    builder.face([u0, 0.015, half], [u1 - u0, 0, 0], [0, 0, -2 * half], carpet, 0.6);
  // The step before the iconostasis, under its red cloth.
  builder.box([9.3, 0, -6.2], [NAVE_U, 0.32, 6.2], RED, 0.6);
}
