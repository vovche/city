import { expect, test } from 'bun:test';
import {
  GROUND_KIND,
  KIND_CELLS,
  drawGroundKinds,
  groundKindOf,
  kindAt,
  type GroundPart,
} from '../../src/render/city/ground-kinds';

const BOUNDS = [-460, -460, 460, 460] as const;

const quad = (material: string, x0: number, z0: number, x1: number, z1: number): GroundPart => ({
  material,
  positions: Float32Array.from([x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1]),
  indices: [0, 1, 2, 0, 2, 3],
});

test('names of the map find their kind', () => {
  for (const [name, kind] of [
    ['green_grass', 'lawn'],
    ['green_meadow_b', 'meadow'],
    ['green_forest', 'forest'],
    ['road_major', 'asphalt'],
    ['region_road_minor', 'asphalt'],
    ['yard_asphalt', 'asphalt'],
    ['sidewalk', 'paving'],
    ['shoulder_dirt', 'track'],
    ['path_river_gravel', 'path'],
    ['house_path', 'path'],
    ['ground_wet_bank', 'bank'],
    ['terrain', 'terrain'],
  ] as const)
    expect([name, groundKindOf(name)]).toEqual([name, GROUND_KIND[kind]]);
});

test('the top layer wins whatever the order of the parts', () => {
  const parts = [
    quad('road_major', -10, -460, 10, 460),
    quad('green_grass', -460, -460, 460, 460),
    quad('sidewalk', 8, -460, 14, 460),
  ];
  for (const order of [parts, [...parts].reverse()]) {
    const map = drawGroundKinds(order, BOUNDS);
    expect(kindAt(map, 0, 100)).toBe(GROUND_KIND.asphalt);
    expect(kindAt(map, 9, 100)).toBe(GROUND_KIND.asphalt);
    expect(kindAt(map, 12, 100)).toBe(GROUND_KIND.paving);
    expect(kindAt(map, 100, -300)).toBe(GROUND_KIND.lawn);
    expect(kindAt(map, 461, 0)).toBe(GROUND_KIND.none);
  }
});

test('a slanted triangle covers exactly the cells whose middle it covers', () => {
  const corners = [-3.3, -7.9, 41.7, 3.2, 5.1, 38.4] as const;
  const [ax, az, bx, bz, cx, cz] = corners;
  for (const positions of [
    [ax, 0, az, bx, 0, bz, cx, 0, cz],
    [cx, 0, cz, bx, 0, bz, ax, 0, az],
  ]) {
    const map = drawGroundKinds(
      [{ material: 'sidewalk', positions: Float32Array.from(positions), indices: [0, 1, 2] }],
      BOUNDS,
    );
    const side = (px: number, pz: number, qx: number, qz: number, x: number, z: number) =>
      Math.sign((qx - px) * (z - pz) - (qz - pz) * (x - px));
    let wrong = 0;
    for (let i = 0; i < KIND_CELLS * KIND_CELLS; i++) {
      const x = BOUNDS[0] + (i % KIND_CELLS) + 0.5;
      const z = BOUNDS[1] + Math.floor(i / KIND_CELLS) + 0.5;
      const sides = [
        side(ax, az, bx, bz, x, z),
        side(bx, bz, cx, cz, x, z),
        side(cx, cz, ax, az, x, z),
      ];
      const inside = sides.every(s => s >= 0) || sides.every(s => s <= 0);
      if (inside !== map.data[i]! > 0) wrong++;
    }
    expect(wrong).toBe(0);
  }
});

test('short and long rows cover both endpoints and stay inside their tile', () => {
  // Put the lower edge through cell centres, so a single triangle fills the whole span.
  const [x0, z0] = BOUNDS;
  const spans = [
    [3, 1],
    [7, 23],
    [9, 24],
    [13, 25],
    [-3, 24],
    [KIND_CELLS - 25, 30],
  ] as const;
  const stripes = spans.map(([left, width], i) => {
    const z = z0 + 2 * i + 0.5;
    return quad('road_major', x0 + left, z, x0 + left + width, z + 0.9);
  });
  const { data } = drawGroundKinds(stripes, BOUNDS);
  spans.forEach(([left, width], i) => {
    const row = 2 * i * KIND_CELLS;
    const expected = new Uint8Array(KIND_CELLS);
    expected.fill(GROUND_KIND.asphalt, Math.max(0, left), Math.min(KIND_CELLS, left + width));
    expect(data.slice(row, row + KIND_CELLS)).toEqual(expected);
    expect(data[row + KIND_CELLS]).toBe(GROUND_KIND.none);
  });
});
