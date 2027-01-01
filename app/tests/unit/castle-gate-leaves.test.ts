import { expect, test } from 'bun:test';
import {
  frame,
  grainFaces,
  leafPose,
  panels,
  PLANK_FACE,
  planks,
  type Point,
  type Side,
} from '../../src/site/castle-gate/leaf-shape';
import { fromGate, HALF_WALL_M, LEAF, OPENING, WICKET } from '../../src/site/castle-gate/plan';

function inside(polygon: Point[], [x, y]: Point) {
  return polygon.every(([a, b], i) => {
    const [c, d] = polygon[(i + 1) % polygon.length]!;
    return (c - a) * (y - b) - (d - b) * (x - a) >= -1e-9;
  });
}

function timbers(wicket: boolean) {
  return [
    ...frame(wicket),
    ...panels(wicket).map(({ outline }) => ({ outline, back: -PLANK_FACE, front: PLANK_FACE })),
  ];
}

const shut = [...timbers(false), ...timbers(true)];

test('every plank is a convex strip inside its panel with 7 mm between strips', () => {
  const all = [...panels(false), ...panels(true)];
  expect(all.map(panel => panel.slope)).toEqual([-1, 1, -1, 1]);
  for (const panel of all) {
    const boards = planks(panel);
    expect(boards.length).toBeGreaterThan(5);
    let last: number | undefined;
    for (const board of boards) {
      expect(board.length).toBeGreaterThanOrEqual(3);
      for (const point of board) {
        expect(inside(panel.outline, point)).toBe(true);
        expect(inside(board, point)).toBe(true);
      }
      const offsets = board.map(([x, y]) => (y - panel.slope * x) / Math.SQRT2);
      const start = Math.min(...offsets);
      if (last !== undefined) expect(start - last).toBeCloseTo(0.007, 8);
      last = Math.max(...offsets);
      expect(last - start).toBeLessThanOrEqual(0.13 + 1e-9);
    }
  }
});

test('the opening for the wicket is free of the fixed panels, frame and bracing', () => {
  for (const { outline } of timbers(false)) {
    expect(
      outline.every(([x]) => x <= WICKET.from) ||
        outline.every(([x]) => x >= WICKET.to) ||
        outline.every(([, y]) => y >= WICKET.height),
    ).toBe(true);
  }
  for (const { outline } of timbers(true))
    for (const [x, y] of outline) {
      expect(x).toBeWithin(WICKET.from, WICKET.to + 1e-9);
      expect(y).toBeWithin(LEAF.foot, WICKET.height + 1e-9);
    }
});

test('splitting the grain at the scan joint leaves two complete, outward-facing caps', () => {
  function area(points: Point[]) {
    return points.reduce((sum, [x, y], i) => {
      const [a, b] = points[(i + 1) % points.length]!;
      return sum + (x * b - y * a) / 2;
    }, 0);
  }
  for (const wicket of [false, true]) {
    const boards = panels(wicket).flatMap(panel =>
      planks(panel).map(outline => ({ outline, grain: (panel.slope * Math.PI) / 4 })),
    );
    for (const { outline, grain } of [...boards, ...frame(wicket)]) {
      const areas = grainFaces(outline, grain).map(area);
      expect(Math.min(...areas)).toBeGreaterThan(0);
      expect(areas.reduce((a, b) => a + b)).toBeCloseTo(area(outline), 9);
    }
  }
});

test('the shut frame and panels cover the opening from the foot to the arch', () => {
  for (let i = 0; i <= 100; i++) {
    const x = (OPENING.half * i) / 100;
    const top = OPENING.height - OPENING.rise * (1 - Math.sqrt(1 - (x / OPENING.half) ** 2));
    for (let j = 0; j <= 80; j++) {
      const y = LEAF.foot + ((top - LEAF.foot) * j) / 80;
      expect(shut.some(({ outline }) => inside(outline, [x, y]))).toBe(true);
    }
  }
});

// Apply the mesh's Y rotation to its local depth and span, then measure on the wall axes.
function position(side: Side, open: number, x: number, depth: number) {
  const pose = leafPose(side, open);
  const c = Math.cos(pose.yaw);
  const s = Math.sin(pose.yaw);
  const z = side * (x - LEAF.hinge);
  return fromGate(pose.x + c * depth + s * z, pose.z - s * depth + c * z);
}

test('the mirrored leaves meet at the seam and both swing into the court', () => {
  for (const side of [-1, 1] as const) {
    const seam = position(side, 0, 0, 0);
    expect(seam.south).toBeCloseTo(0, 3);
    expect(seam.out).toBeCloseTo(-LEAF.inset, 3);
    expect(position(side, 1, 0, 0).out).toBeLessThan(-LEAF.inset - 1.5);
  }
  for (const open of [0, 0.5, 1])
    for (const { outline } of shut)
      for (const [x] of outline) {
        const north = position(-1, open, x, 0);
        const south = position(1, open, x, 0);
        expect(north.south).toBeCloseTo(-south.south, 3);
        expect(north.out).toBeCloseTo(south.out, 3);
      }
});

test('at 100 degrees even the ledger ends clear the full three-metre passage', () => {
  // The extreme south coordinates of a convex prism occur at its corners. Check
  // the entire swing-end footprint, including the first 5 cm and past 1.7 m.
  for (const side of [-1, 1] as const)
    for (const { outline, back, front } of shut)
      for (const [x] of outline)
        for (const depth of [back, front]) {
          const point = position(side, 1, x, depth);
          expect(point.out).toBeLessThan(-HALF_WALL_M);
          expect(side * point.south).toBeGreaterThanOrEqual(OPENING.half);
        }
});
