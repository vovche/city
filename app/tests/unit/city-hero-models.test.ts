// The way of a landmark model to its page: names, coordinates, place, and the old faults.
import { describe, expect, test } from 'bun:test';
import { bodyBoxes, connectedBodies } from '../../src/render/city/heroes/connected';
import { groundReader, packHero, squareAround } from '../../src/render/city/heroes/hero-build';
import { fadeFragment } from '../../src/render/city/heroes/hero-fade';
import { kitName, metreUvs, paneUvs } from '../../src/render/city/heroes/hero-looks';
import { finalName } from '../../src/render/city/heroes/kit-name';
import {
  dropHiddenBottoms,
  flipSchool,
  repairLandmarks,
  rescueSeats,
} from '../../src/render/city/heroes/landmark-repair';
import { lookRule } from '../../src/render/city/look-rules';
import type { SourcePart } from '../../src/render/city/page-source';
import { inventedTile, readRanges, readVertex } from './city-page-fixture';

/** Upright panes one metre wide, seen from the south, their lower left corners at `lefts`. */
function panes(material: string, lefts: readonly number[], high = 2, wide = 1): SourcePart {
  const positions = lefts.flatMap(x => [
    x,
    1,
    0,
    x + wide,
    1,
    0,
    x + wide,
    1 + high,
    0,
    x,
    1 + high,
    0,
  ]);
  return {
    node: 'okhtyrka',
    material,
    look: 0,
    positions: Float32Array.from(positions),
    normals: Float32Array.from(lefts.flatMap(() => [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1])),
    uv: null,
    ambient: null,
    indices: Uint32Array.from(lefts.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k))),
  };
}
const colour = (r: number, g: number, b: number) => [r, g, b, 1] as const;

describe('names of paint', () => {
  test('a tint over a scan becomes the final colour, so that red brick stays red', () => {
    const name = finalName({ name: 'brick_old__f6eeee', colour: colour(0.1751, 0.0684, 0.04275) });
    const [r, g, b] = lookRule({ name, image: null }).tone as readonly number[];
    expect(r).toBeCloseTo(0.1751, 2);
    expect(g).toBeCloseTo(0.0684, 2);
    expect(b).toBeCloseTo(0.0428, 2);
  });
  test('paint, bare scans and names of the map stay as they are', () => {
    const paint = { name: 'metal_painted__33383a', colour: colour(0.0331, 0.03955, 0.04231) };
    expect(finalName(paint)).toBe(paint.name);
    const bare = { name: 'concrete_ground__ffffff', colour: colour(0.3, 0.29, 0.27) };
    expect(finalName(bare)).toBe(bare.name);
    expect(finalName({ name: 'brick_red', colour: colour(0.2, 0.1, 0.1) })).toBe('brick_red');
    expect(finalName({ name: 'gold__c9a23c', colour: colour(1, 1, 1) })).toBe('gold__c9a23c');
  });
  test('old models get kit names and keep their colour', () => {
    expect(kitName({ name: 'panel9_glass', colour: colour(0, 0, 0) })).toBe('glass__000000');
    expect(kitName({ name: 'school2_roof_red', colour: colour(1, 0, 0) })).toBe(
      'roof_seam__ff0000',
    );
    expect(kitName({ name: 'something', colour: colour(1, 1, 1) })).toBe('plaster_smooth__ffffff');
  });
});

describe('coordinates of old models', () => {
  test('are metres along the face and down it', () => {
    const uv = metreUvs(panes('wall', [3]));
    expect(uv[2]! - uv[0]!).toBeCloseTo(1);
    expect(uv[5]! - uv[3]!).toBeCloseTo(-2);
  });
  test('give every pane its number and a share across and down', () => {
    const uv = paneUvs(panes('glass', [0, 5]));
    expect([...uv.slice(0, 8)]).toEqual([0, 1, 1, 1, 1, 0, 0, 0]);
    expect(Math.floor(uv[8]!)).toBe(1);
  });
});

test('bodies are told apart, also when their corners are not shared', () => {
  const part = panes('car_blue', [0, 1, 5]);
  const bodies = connectedBodies(part.positions, part.indices);
  expect(bodies.count).toBe(2);
  expect([...bodyBoxes(bodies, part.positions, part.indices).slice(0, 6)]).toEqual([
    0, 1, 0, 2, 3, 0,
  ]);
});

describe('faults of old packages', () => {
  const school = (top: number): SourcePart => ({
    ...panes('school', [0]),
    node: 'hero_lod_school-2',
    uv: Float32Array.from([0, 0.1, 1, 0.1, 1, top, 0, top]),
  });
  test('an upside down facade is turned, a right one is not', () => {
    const [wrong, right] = [school(0.95), school(0.6)];
    flipSchool(wrong);
    flipSchool(right);
    expect(wrong.uv![1]).toBeCloseTo(0.9);
    expect(right.uv![1]).toBeCloseTo(0.1);
  });
  test('the hidden underside of a wing goes, a sill stays', () => {
    const down = (size: number): SourcePart => ({
      ...panes('landmark_roof', [0]),
      positions: Float32Array.from([0, 9, 0, size, 9, 0, size, 9, size, 0, 9, size]),
      normals: Float32Array.from([0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0]),
    });
    const [wing, sill] = [down(30), down(3)];
    dropHiddenBottoms(wing);
    dropHiddenBottoms(sill);
    expect(wing.indices.length).toBe(0);
    expect(sill.indices.length).toBe(6);
  });
  test('a long row of seats is no parked car', () => {
    const row = Array.from({ length: 9 }, (_, i) => 20 + i);
    const [cars, seats] = rescueSeats(panes('car_blue', [0, ...row]));
    expect(cars!.indices.length).toBe(6);
    expect(seats!.material).toBe('hero/car_blue');
    expect(rescueSeats(panes('car_blue', [0]))).toHaveLength(1);
  });
  test('a sound tile passes unchanged', () => {
    const tile = inventedTile();
    expect(repairLandmarks(tile).parts).toEqual(inventedTile().parts);
  });
});

describe('a page of its own', () => {
  const wall = (): SourcePart => ({ ...panes('brick_red', [0], 2, 4), node: 'wall' });
  const look = {
    name: 'brick_red__ffffff',
    colour: colour(0.2, 0.1, 0.05),
    metal: 0,
    rough: 1,
    glow: [0, 0, 0] as const,
    image: null,
  };
  const query = {
    id: 'tower',
    place: { x: 100, y: 10, z: -50, yaw: Math.PI / 2 },
    ground: { x0: 0, z0: -200, step: 200, side: 2, heights: new Float32Array(4).fill(10) },
  };
  test('stands at its place, turned from east to south', () => {
    const page = packHero({ looks: [look], parts: [wall()] }, query);
    expect(page.id).toBe('hero/tower');
    expect(page.things.map(({ id }) => id)).toEqual(['hero_full_tower']);
    const [x0, y0, z0, x1, y1, z1] = page.things[0]!.box;
    [x0, y0, z0, x1, y1, z1].forEach((v, i) =>
      expect(v!).toBeCloseTo([100, 11, -50, 100, 13, -46][i]!, 1),
    );
    expect(readRanges(page).length).toBeGreaterThan(0);
    const { normal } = readVertex(page, 0);
    expect(normal[0]).toBeCloseTo(-1, 1);
  });
  test('refuses models with pictures, which no layer waits for', () => {
    const pictured = { ...look, image: 'a.webp' };
    expect(() => packHero({ looks: [pictured], parts: [wall()] }, query)).toThrow('pictures');
  });
  test('has a square around everything', () => {
    const [x0, z0, x1, z1] = squareAround([wall()]);
    expect(x1 - x0).toBeCloseTo(6);
    expect(z1 - z0).toBeCloseTo(6);
  });
  test('knows the ground between the points of its grid', () => {
    const at = groundReader({
      x0: 0,
      z0: 0,
      step: 10,
      side: 2,
      heights: Float32Array.of(0, 10, 20, 30),
    });
    expect(at(5, 0)).toBeCloseTo(5, 1);
    expect(at(0, 5)).toBeCloseTo(10, 1);
    expect(at(-50, -50)).toBeCloseTo(0, 1);
  });
});

test('the fade stands in front of the wall shader, whatever that holds', () => {
  const text = fadeFragment('uniform float a;\nvoid main() {\n  a;\n}');
  expect(text.indexOf('discard')).toBeLessThan(text.indexOf('  a;'));
  expect(() => fadeFragment('nothing')).toThrow('main');
  expect(fadeFragment()).toContain('uFade');
});
