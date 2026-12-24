import { expect, test } from 'bun:test';
import { indexTriangles, type Soup, type TileIndex } from '../../src/render/okh-art/detail-index';
import {
  FLOWER_KINDS,
  MEADOW_CELL_M,
  planMeadowCell,
  type MeadowPlan,
} from '../../src/render/okh-art/meadow-field';

const SPACING_M = 0.5;

/** A horizontal rectangle at height y. */
function sheet(
  material: string,
  layer: Soup['layer'],
  y: number,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  near = true,
): Soup {
  return {
    positions: new Float32Array([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1]),
    indices: [0, 1, 2, 0, 2, 3],
    material,
    layer,
    near,
  };
}

function plan(...soups: Soup[]): MeadowPlan | null {
  const index: TileIndex = { soups, buckets: new Map() };
  soups.forEach((soup, i) => indexTriangles(index, i, 0, soup.indices.length));
  const steps = planMeadowCell([index], 0, 0, SPACING_M);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

const lawn = sheet('ground_grass_1', 'ground', 5, [-20, -20, 40, 40]);
const place = (p: MeadowPlan, i: number) => [...p.matrices.subarray(i * 16 + 12, i * 16 + 15)];

test('grass covers a lawn evenly, stays in its square and is the same every time', () => {
  const p = plan(lawn)!;
  expect(p.count).toBe((MEADOW_CELL_M / SPACING_M) ** 2);
  const quarters = [0, 0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = place(p, i);
    expect(y).toBe(5);
    expect(Math.min(x!, z!)).toBeGreaterThanOrEqual(0);
    expect(Math.max(x!, z!)).toBeLessThanOrEqual(MEADOW_CELL_M);
    // Far squares draw only the first tufts: they must not come from one corner.
    if (i < p.count / 4) quarters[(x! > 8 ? 1 : 0) + (z! > 8 ? 2 : 0)]!++;
    const flower = p.tints[i * 4 + 3]!;
    expect(Number.isInteger(flower) && flower >= 0 && flower <= FLOWER_KINDS).toBe(true);
  }
  for (const share of quarters) expect(share).toBeGreaterThan(p.count / 4 / 4 / 2);
  expect(plan(lawn)).toEqual(p);
});

test('no grass on a road, under a roof, on another soil or on a far tile', () => {
  const road = sheet('road_minor', 'roads', 5.05, [4, -20, 10, 40]);
  const cut = plan(lawn, road)!;
  expect(cut.count).toBeGreaterThan(0);
  for (let i = 0; i < cut.count; i++) {
    const x = place(cut, i)[0]!;
    expect(x < 4 || x > 10).toBe(true);
  }
  expect(plan(lawn, sheet('roof_metal_red', 'buildings', 9, [-20, -20, 40, 40]))).toBeNull();
  // Sand on the lawn hides it; the neighbouring field a little lower does not.
  const sand = plan(lawn, sheet('ground_sand', 'ground', 5.02, [-20, -20, 8, 40]))!;
  for (let i = 0; i < sand.count; i++) expect(place(sand, i)[0]).toBeGreaterThanOrEqual(8);
  const field = sheet('ground_field_3', 'ground', 4.9, [-20, -20, 40, 40]);
  expect(plan(lawn, field)!.count).toBe(plan(lawn)!.count);
  // A wire overhead and a buried pipe do not stop it.
  const props = [9, 2].map(y => sheet('wire', 'props', y, [-20, -20, 40, 40]));
  expect(plan(lawn, ...props)!.count).toBe(plan(lawn)!.count);
  expect(plan(sheet('ground_field_3', 'ground', 5, [-20, -20, 40, 40]))).toBeNull();
  expect(plan(sheet('ground_grass_1', 'ground', 5, [-20, -20, 40, 40], false))).toBeNull();
});
