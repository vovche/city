import { expect, test } from 'bun:test';
import { LOOK_KIND, SURFACE_TRAIT } from '../../src/render/city/look-kinds';
import { lookRule } from '../../src/render/city/look-rules';
import { LOOK_TEXELS, lookFloats, type LookSources } from '../../src/render/city/look-table';
import type { PageLook } from '../../src/render/city/page-format';

const rule = (name: string, image: string | null = null) => lookRule({ name, image });

test('a painted model names its surface and its paint', () => {
  const { surface, tone, kind, ownUv } = rule('plaster_rough__ff8000');
  expect({ surface, kind, ownUv }).toEqual({
    surface: 'plaster_rough',
    kind: LOOK_KIND.surface,
    ownUv: true,
  });
  const [r, g, b] = tone as readonly [number, number, number];
  expect(r).toBeCloseTo(1, 5);
  expect(g).toBeCloseTo(0.2159, 3);
  expect(b).toBe(0);
  expect(rule('roof_slate__ffffff').tone).toBe('scan');
  expect(rule('glass__203040').kind).toBe(LOOK_KIND.glass);
});

test('an unknown wall keeps its own colour or its own picture', () => {
  expect(rule('something_new')).toMatchObject({ kind: LOOK_KIND.surface, tone: 'paint' });
  expect(rule('shop_front', 'atlases/a.webp').kind).toBe(LOOK_KIND.picture);
});

test('old masonry and bare rock get their own wear, in models and in tiles', () => {
  expect(rule('stone_rubble__a0977f').trait).toBe(SURFACE_TRAIT.masonry);
  for (const name of ['cliff_rock', 'cliff_rock__b0a898'])
    expect(rule(name).trait).toBe(SURFACE_TRAIT.rock);
  expect(rule('plaster_worn__a0977f').trait).not.toBe(SURFACE_TRAIT.rock);
});

test('ground is told by its name even when it has a picture', () => {
  for (const [name, kind] of [
    ['road_major', LOOK_KIND.mainRoad],
    ['green_grass', LOOK_KIND.lawn],
    ['region_water', LOOK_KIND.water],
  ] as const)
    expect([name, rule(name, 'atlases/a.webp').kind]).toEqual([name, kind]);
});

test('the numbers for the shader bring a scan to the wanted colour', () => {
  const sources: LookSources = {
    surface: () => ({ layer: 7, sizeM: 2, mean: [0.5, 0.25, 0.1], rough: 0.9 }),
    picture: () => 3,
  };
  const look: PageLook = {
    name: 'plaster_rough__ffffff',
    colour: [1, 1, 1, 1],
    metal: 0,
    rough: 1,
    glow: [0, 0, 0],
    image: null,
  };
  expect(lookFloats(look, sources)).toHaveLength(LOOK_TEXELS * 4);
  expect(lookFloats(look, sources).slice(0, 5)).toEqual([1, 1, 1, 7, 0.5]);
  const red = lookFloats({ ...look, name: 'plaster_rough__ff0000' }, sources);
  expect(red.slice(0, 3)).toEqual([2, 0, 0]);
});
