import type { Scene } from '@babylonjs/core/scene';
import { toWorld, type Goal } from '../game/goal-shot';
import { boxBatch } from './stadium-boxes';

// Local x: along the pitch towards the north goal, z: across. Batch permanent
// geometry into one draw, including the small details such as the railings. Under the snow of winter
// the pitch has no lines and no flags: the ice rink stands on it (render/hockey/rink.ts).
export function stadiumBuild(
  scene: Scene,
  goal: Goal,
  floor: (x: number, z: number) => number,
  winter = false,
) {
  const half = (48 * goal.width) / 7.32,
    wide = (29 * goal.width) / 7.32;
  const point = (x: number, z: number) => toWorld(goal, { along: x - half, across: z, up: 0 });
  const height = (x: number, z: number) => {
    const p = point(x, z);
    return floor(p.x, p.z) - goal.y;
  };
  const { box, finish } = boxBatch();
  const white = 0xfffef4;
  function line(x: number, z: number, u: number, v: number) {
    if (winter) return;
    const dx = u - x,
      dz = v - z,
      len = Math.hypot(dx, dz),
      count = Math.ceil(len / 1.2);
    for (let i = 0; i < count; i++) {
      const a = x + (dx * (i + 0.5)) / count,
        b = z + (dz * (i + 0.5)) / count;
      box(a, height(a, b) + 0.035, b, len / count + 0.012, 0.012, 0.135, white, Math.atan2(dz, dx));
    }
  }
  function arc(x: number, z: number, r: number, start: number, end: number) {
    const n = Math.ceil(Math.abs(end - start) * r * 2);
    for (let i = 0; i < n; i++) {
      const a = start + ((end - start) * i) / n,
        b = start + ((end - start) * (i + 1)) / n;
      line(x + r * Math.cos(a), z + r * Math.sin(a), x + r * Math.cos(b), z + r * Math.sin(b));
    }
  }
  const scale = goal.width / 7.32;
  const dot = (x: number) => winter || box(x, height(x, 0) + 0.04, 0, 0.26, 0.015, 0.26, white);
  dot(0);
  for (const side of [-1, 1]) {
    const x = side * half,
      y = height(x, 0);
    const pen = x - side * 11 * scale,
      theta = Math.acos(5.5 / 9.15),
      start = side === 1 ? Math.PI : 0;
    dot(pen);
    arc(pen, 0, 9.15 * scale, start - theta, start + theta);
    for (const d of [5.5, 16.5]) {
      const face = x - side * d * scale,
        w = (3.66 + d) * scale;
      line(face, -w, face, w);
      for (const j of [-1, 1]) line(x, j * w, face, j * w);
    }
    const net = 0xdddedd;
    for (let k = 0; k <= 32; k++) {
      const w = goal.width * (k / 32 - 0.5);
      box(x + side * 1.65, y + 1.22, w, 0.019, 2.44, 0.019, net);
      box(x + side * 0.825, y + 2.44, w, 1.65, 0.019, 0.019, net);
    }
    for (let k = 0; k <= 13; k++) {
      const h = y + (2.44 * k) / 13;
      box(x + side * 1.65, h, 0, 0.019, 0.019, goal.width, net);
      for (const j of [-1, 1])
        box(x + side * 0.825, h, (j * goal.width) / 2, 1.65, 0.019, 0.019, net);
    }
    box(x, y + 2.44, 0, 0.16, 0.16, goal.width + 0.16, white);
    for (const j of [-1, 1]) {
      const z = j * wide;
      arc(x, z, 0.92, start, start + (side * j * Math.PI) / 2);
      box(x, y + 1.22, (j * goal.width) / 2, 0.16, 2.44, 0.16, white);
      if (winter) continue;
      box(x, height(x, z) + 0.8, z, 0.045, 1.6, 0.045, white);
      box(x + side * 0.21, height(x, z) + 1.44, z, 0.42, 0.29, 0.035, 0xff5c24);
    }
  }
  const steel = 0x233750;
  for (const j of [-1, 1]) {
    const rows = j === 1 ? 7 : 5;
    for (let r = 0; r < rows; r++) {
      const z = j * (wide + 4.8 + r * 0.91),
        h = 0.54 + r * 0.44;
      box(0, h / 2 - 0.28, z, 61, h + 0.56, 0.94, 0xa3acb2);
      for (let k = -2; k <= 2; k++) {
        box(k * 12, h + 0.18, z, 10.9, 0.33, 0.49, steel);
        box(k * 12, h + 0.39, z, 10.95, 0.1, 0.54, (r + k) % 2 ? 0x1975b9 : 0xf5b834);
      }
    }
    for (let k = -3; k <= 3; k++)
      box(k * 10, 2, j * (wide + 4.8 + rows * 0.91), 0.17, 5, 0.17, steel);
    box(0, 4.3, j * (wide + 4.8 + rows * 0.91), 60.2, 0.1, 0.1, steel);
  }
  for (let k = -3; k <= 3; k++) {
    box(k * 10, 3.8, wide + 11.1, 0.34, 8.4, 0.34, steel);
    box(k * 10, 7.85, wide + 7.3, 0.24, 0.36, 9.6, steel);
  }
  box(0, 8.15, wide + 7.3, 63, 0.3, 10, 0x355479);
  if (winter) box(0, 8.38, wide + 7.3, 62.7, 0.18, 9.8, 0xf4f8fb);
  box(0, 8.08, wide + 2.28, 63, 0.51, 0.12, 0xf6b232);
  box(0, 7.77, wide + 2.31, 63, 0.17, 0.16, 0x3395cc);
  const board = half + 10;
  box(board + 0.35, 6.5, 0, 0.66, 6, 16.6, steel);
  for (const j of [-1, 1]) box(board + 0.35, 2, j * 5, 0.58, 5, 0.58, steel);
  const mesh = finish('stadium/stands', scene);
  const centre = point(0, 0);
  mesh.position.set(centre.x, goal.y, centre.z);
  mesh.rotation.y = -Math.atan2(goal.oz, goal.ox);
  return { mesh, point, height, half, wide, board, dispose: () => mesh.dispose(false, true) };
}
export type StadiumBuild = ReturnType<typeof stadiumBuild>;
