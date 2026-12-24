import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CITY_HALF_M,
  LAND_KIND,
  LAND_WORLD,
  REGION_HALF_M,
  landAlpha,
} from '../../src/render/city/horizon/land-files';
import {
  buildLand,
  coverCorners,
  createLandHeight,
  LAST_LINE_M,
  type HeightGrid,
  type LandGrid,
} from '../../src/render/city/horizon/land-grid';

function hills(half: number, n: number, bump: number): HeightGrid {
  const cell = (2 * half) / n;
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const [x, z] = [i * cell - half, j * cell - half];
      // Different along x and z: mixed-up axes must fail.
      heights[j * (n + 1) + i] = 60 + x / 400 + 25 * Math.sin(z / 900) + bump * Math.sin(x / 90);
    }
  return { x0: -half, z0: -half, cell, n, heights };
}
const region = hills(REGION_HALF_M, 238, 3);
const city = hills(CITY_HALF_M, 280, 8);
const fine = buildLand(region, city, 'fine');
const coarse = buildLand(region, city, 'coarse');

/** Height of the sunk triangles at a place, the way the GPU fills them. */
function sunkAt({ corners, indices, lines }: LandGrid, x: number, z: number): number {
  const c = (v: number, k: number) => corners[v * 4 + k]!;
  // The two triangles of the cell the place lies in.
  const cellOf = (at: number): number => lines.findIndex(line => line > at) - 1;
  const first = (cellOf(z) * (lines.length - 1) + cellOf(x)) * 6;
  for (let t = first; t < first + 6; t += 3) {
    const [a, b, d] = [indices[t]!, indices[t + 1]!, indices[t + 2]!];
    const area =
      (c(b, 0) - c(a, 0)) * (c(d, 1) - c(a, 1)) - (c(d, 0) - c(a, 0)) * (c(b, 1) - c(a, 1));
    const u = ((x - c(a, 0)) * (c(d, 1) - c(a, 1)) - (c(d, 0) - c(a, 0)) * (z - c(a, 1))) / area;
    const w = ((c(b, 0) - c(a, 0)) * (z - c(a, 1)) - (x - c(a, 0)) * (c(b, 1) - c(a, 1))) / area;
    if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue;
    const y = (v: number) => c(v, 2) - c(v, 3);
    return y(a) + u * (y(b) - y(a)) + w * (y(d) - y(a));
  }
  return NaN;
}

describe('far land', () => {
  test('keeps its budget of triangles and fits 16-bit indices', () => {
    expect(fine.indices.length / 3).toBeLessThanOrEqual(28_500);
    expect(coarse.indices.length / 3).toBeLessThanOrEqual(8_000);
    expect(fine.lines.length ** 2).toBeLessThan(65536);
    expect(fine.lines.at(-1)).toBeGreaterThan(LAST_LINE_M);
    expect(fine.lines.at(-2)).toBeLessThan(LAST_LINE_M);
  });

  test('lies below every tile when it is covered', () => {
    const ground = createLandHeight(region, city);
    for (const land of [fine, coarse]) {
      let highest = -Infinity;
      for (let k = 0; k < 1500; k++) {
        const x = (((k * 7919) % 30011) / 30011 - 0.5) * 2 * 15000;
        const z = (((k * 104729) % 30013) / 30013 - 0.5) * 2 * 15000;
        highest = Math.max(highest, sunkAt(land, x, z) - ground(x, z));
      }
      expect(highest).toBeLessThan(0);
    }
  });

  test('all triangles look up', () => {
    const { corners, indices } = coarse;
    const c = (v: number, k: number) => corners[v * 4 + k]!;
    for (let t = 0; t < indices.length; t += 3) {
      const [a, b, d] = [indices[t]!, indices[t + 1]!, indices[t + 2]!];
      const turn =
        (c(b, 0) - c(a, 0)) * (c(d, 1) - c(a, 1)) - (c(d, 0) - c(a, 0)) * (c(b, 1) - c(a, 1));
      expect(turn).toBeLessThan(0);
    }
  });

  test('goes on without a step at the rim of the known country', () => {
    const ground = createLandHeight(region, null);
    for (const z of [-9000, 0, 12000])
      expect(Math.abs(ground(REGION_HALF_M - 1, z) - ground(REGION_HALF_M + 1, z))).toBeLessThan(
        0.2,
      );
  });

  test('counts the tiles over a corner and forgets them again', () => {
    const { lines } = coarse;
    const covered = new Uint8Array(lines.length ** 2);
    const tile = [-920, 920, 920, 2760] as const;
    coverCorners(covered, lines, tile, 1);
    expect(covered.some(n => n === 1)).toBe(true);
    lines.forEach((z, j) =>
      lines.forEach((x, i) => {
        if (x > tile[0] && x < tile[2] && z > tile[1] && z < tile[3])
          expect(covered[j * lines.length + i]).toBe(1);
      }),
    );
    coverCorners(covered, lines, tile, -1);
    expect(covered.every(n => n === 0)).toBe(true);
  });

  test('was painted from the map that is there', () => {
    const map = join(import.meta.dir, '../../public/okhtyrka/world.version');
    // Another map: paint it again with tools/horizon.
    if (existsSync(map)) expect(LAND_WORLD).toBe(readFileSync(map, 'utf8').trim());
  });

  test('packs the kind of land into alpha', () => {
    expect(landAlpha(0, 0, 0)).toBe(Math.round(LAND_KIND.open * 255));
    expect(landAlpha(255, 0, 0)).toBe(255);
    expect(landAlpha(255, 255, 0)).toBe(0);
    expect(landAlpha(0, 0, 255)).toBe(Math.round(LAND_KIND.built * 255));
  });
});
