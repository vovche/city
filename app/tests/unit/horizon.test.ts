import { describe, expect, test } from 'bun:test';
import {
  HORIZON_RING_M,
  horizonVertexData,
  linearToSrgb,
  perimeterPoint,
  readHorizon,
  type HorizonEdge,
} from '../../src/render/horizon';

const edge: HorizonEdge = {
  halfX: 100,
  halfZ: 50,
  steps: 2,
  edge: [10, 12, 14, 16, 18, 20, 22, 24],
};
const near = (received: number, expected: number) => Math.abs(received - expected) < 1e-6; // colours are stored as float32

describe('readHorizon', () => {
  test('accepts a well-formed block and copies its fields', () => {
    expect(readHorizon(edge)).toEqual(edge);
  });
  test('keeps measured colours and refuses a colour list that does not match the border', () => {
    const colour = edge.edge.map(() => [0.1, 0.2, 0.3]);
    expect(readHorizon({ ...edge, colour })).toEqual({ ...edge, colour });
    expect(readHorizon({ ...edge, colour: colour.slice(1) })).toBeNull();
    expect(readHorizon({ ...edge, colour: [...colour.slice(1), [0.1, 0.2]] })).toBeNull();
  });
  test('rejects a missing, short or non-finite border and non-positive bounds', () => {
    expect(readHorizon(undefined)).toBeNull();
    expect(readHorizon({ ...edge, edge: [1, 2] })).toBeNull();
    expect(readHorizon({ ...edge, edge: [...edge.edge.slice(0, 7), 'x'] })).toBeNull();
    expect(readHorizon({ ...edge, halfX: 0 })).toBeNull();
    expect(readHorizon({ ...edge, steps: 1.5 })).toBeNull();
  });
});

describe('perimeterPoint', () => {
  test('walks the north edge west to east, then the east, south and west edges', () => {
    expect(perimeterPoint(10, 4, 0)).toEqual([-10, -4]);
    expect(perimeterPoint(10, 4, 0.5)).toEqual([0, -4]);
    expect(perimeterPoint(10, 4, 1.5)).toEqual([10, 0]);
    expect(perimeterPoint(10, 4, 2.5)).toEqual([0, 4]);
    expect(perimeterPoint(10, 4, 3.5)).toEqual([-10, 0]);
  });
});

describe('horizonVertexData', () => {
  test('the first ring is the border, dropped a little below the terrain', () => {
    const { positions } = horizonVertexData(edge);
    const point = (k: number) => Array.from(positions.slice(3 * k, 3 * k + 3));
    expect(point(0)).toEqual([-100, 6, -50]);
    expect(point(2)).toEqual([100, 10, -50]);
    expect(point(4)).toEqual([100, 14, 50]);
    expect(positions.length).toBe(HORIZON_RING_M.length * 8 * 3);
  });
  test('the last ring lies at the farthest distance and joins the plain', () => {
    const { positions, indices } = horizonVertexData(edge);
    const last = (HORIZON_RING_M.length - 1) * 8;
    const [x, y, z] = Array.from(positions.slice(3 * last, 3 * last + 3));
    expect([x, z]).toEqual([-100 - HORIZON_RING_M.at(-1)!, -50 - HORIZON_RING_M.at(-1)!]);
    expect(Math.abs(y! - 17)).toBeLessThanOrEqual(45); // the plain (mean border 17), within the far hills
    expect(indices.length).toBe((HORIZON_RING_M.length - 1) * 8 * 6);
    expect(Math.max(...indices)).toBe(HORIZON_RING_M.length * 8 - 1);
  });
  test('the border keeps its colours and every ring fades to their mean', () => {
    const colour = Array.from({ length: 8 }, (_, k) => [k / 10, 0.5, 0.25] as const);
    const { colours } = horizonVertexData({ ...edge, colour });
    const rgba = (ring: number, k: number) =>
      Array.from(colours.slice(4 * (ring * 8 + k), 4 * (ring * 8 + k) + 4));
    const first = rgba(0, 3);
    expect(first.slice(0, 3).every((v, c) => near(v, linearToSrgb([0.3, 0.5, 0.25][c]!)))).toBe(
      true,
    );
    expect(first[3]).toBe(1); // alpha is not encoded
    const last = HORIZON_RING_M.length - 1;
    expect(
      rgba(last, 5)
        .slice(0, 3)
        .every((v, c) => near(v, linearToSrgb([0.35, 0.5, 0.25][c]!))),
    ).toBe(true);
    // 1100 m out (ring 4) of the 9000 m blend: the first point is 4% towards the mean
    const t = 1100 / 9000;
    expect(near(rgba(4, 0)[0]!, linearToSrgb(0.35 * t * t * (3 - 2 * t)))).toBe(true);
  });
});
