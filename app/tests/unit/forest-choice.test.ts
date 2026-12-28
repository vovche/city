import { describe, expect, test } from 'bun:test';
import { createFallingTrees } from '../../src/render/forest/falling-trees';
import { sortPlants } from '../../src/render/forest/plants';
import { SPECIES, SPECIES_NUMBER } from '../../src/render/forest/species';
import { makeStandInShapes } from '../../src/render/forest/stand-in-trees';
import {
  createTreeChoice,
  INSTANCE_FLOATS,
  LEVELS,
  PICTURE,
  PICTURES_TO,
  type TreeList,
} from '../../src/render/forest/tree-choice';
import { readLibrary, VERTEX, woodFirst } from '../../src/render/forest/tree-library';

const library = readLibrary(makeStandInShapes());
const row = (x: number, z: number) => ({
  x,
  z,
  y: 0,
  height: 12,
  species: SPECIES_NUMBER.linden,
  look: 1,
});
/** A view that sees everything. */
const view = (x: number) => ({ eye: [x, 6, 0], planes: new Float64Array(16) });
const REACH = { near: 30, middle: 80, low: 150, mostNear: 100, mostMiddle: 1000, mostLow: 5000 };

describe('the tree library', () => {
  test('evergreen and deciduous cards both go to the leaf shader', () => {
    const vertices = new Uint8Array(9 * VERTEX.bytes);
    const indices = Uint32Array.from({ length: 9 }, (_, i) => i);
    for (let i = 0; i < 9; i++)
      vertices[i * VERTEX.bytes + VERTEX.kind + 1] = i < 3 ? 2 : i < 6 ? 0 : 1;
    expect(woodFirst(indices, vertices, 0, indices.length)).toBe(3);
    expect([...indices]).toEqual([3, 4, 5, 0, 1, 2, 6, 7, 8]);
  });

  test('every species has models with three levels, wood before leaves', () => {
    expect(library.species.length).toBe(SPECIES.length);
    for (const { wild, tended, pruned } of library.species)
      for (const list of [wild, tended, pruned]) expect(list.length).toBeGreaterThan(0);
    for (const { levels } of library.models) {
      expect(levels.length).toBe(LEVELS);
      for (const { first, count, bark } of levels) {
        const kindAt = (i: number): number =>
          library.vertices[library.indices[i]! * VERTEX.bytes + VERTEX.kind + 1]!;
        expect(kindAt(first)).toBe(0);
        expect(kindAt(first + bark - 1)).toBe(0);
        expect(kindAt(first + bark)).toBe(1);
        expect(kindAt(first + count - 1)).toBe(1);
      }
    }
  });
});

describe('choice of the models', () => {
  const inUse = ({ groups, groupCount, instances, pictures, pictureCount }: TreeList) => [
    ...Array.from({ length: groupCount }, (_, g) => ({
      level: groups[g * 3]! % LEVELS,
      fade: instances[groups[g * 3 + 1]! * INSTANCE_FLOATS + 6]!,
    })),
    ...Array.from({ length: pictureCount }, (_, k) => ({
      level: PICTURE,
      fade: pictures[k * 2 + 1]!,
    })),
  ];

  test('one model per ring, then the picture, then the static forest', () => {
    const at = (x: number) => {
      const choice = createTreeChoice(sortPlants([row(0, 0)]), library, REACH);
      choice.choose(view(x), 0);
      return inUse(choice.list);
    };
    expect(at(10)).toEqual([{ level: 0, fade: 1 }]);
    expect(at(50)).toEqual([{ level: 1, fade: 1 }]);
    expect(at(120)).toEqual([{ level: 2, fade: 1 }]);
    expect(at(170)).toEqual([{ level: PICTURE, fade: 1 }]);
    expect(at(150 * PICTURES_TO + 1)).toEqual([]);
  });

  test('a border that is crossed fades over some frames and then rests', () => {
    const choice = createTreeChoice(sortPlants([row(0, 0)]), library, REACH);
    choice.choose(view(28), 0.02);
    choice.choose(view(31), 0.02);
    // Within the slack nothing changes.
    expect(inUse(choice.list)).toEqual([{ level: 0, fade: 1 }]);
    choice.choose(view(33), 0.02);
    choice.choose(view(33), 0.1);
    const [a, b] = inUse(choice.list);
    expect([a!.level, b!.level]).toEqual([0, 1]);
    expect(b!.fade).toBeGreaterThan(0.2);
    expect(a!.fade).toBe(-b!.fade);
    for (let i = 0; i < 6; i++) choice.choose(view(33), 0.1);
    expect(inUse(choice.list)).toEqual([{ level: 1, fade: 1 }]);
  });

  test('a crowd shortens the first ring', () => {
    const plants = sortPlants(Array.from({ length: 200 }, (_, i) => row(i / 10, 3)));
    const choice = createTreeChoice(plants, library, { ...REACH, mostNear: 40 });
    choice.choose(view(0), 0.02);
    expect(choice.ends[0]).toBeLessThan(8);
    expect(choice.list.count).toBeGreaterThanOrEqual(200);
  });

  test('a second level change starts after a fade even when the eye stops moving', () => {
    const choice = createTreeChoice(sortPlants([row(0, 0)]), library, REACH);
    choice.choose(view(27), 0);
    choice.choose(view(33), 0.1);
    choice.choose(view(27), 0.4);
    expect(inUse(choice.list)).toEqual([{ level: 1, fade: 1 }]);
    choice.choose(view(27), 0.1);
    expect(inUse(choice.list).map(item => item.level)).toEqual([0, 1]);
    choice.choose(view(27), 0.4);
    expect(inUse(choice.list)).toEqual([{ level: 0, fade: 1 }]);
    const revision = choice.list.revision;
    choice.choose(view(27), 0.1);
    expect(choice.list.revision).toBe(revision);
  });

  test('a fade continues behind the camera until its model is ready', () => {
    const choice = createTreeChoice(sortPlants([row(0, 0)]), library, REACH);
    const camera = view(27);
    camera.planes[3] = -1;
    choice.choose(camera, 0);
    camera.eye[0] = 33;
    choice.choose(camera, 0.1);
    choice.choose(camera, 0.4);
    expect(choice.list.count).toBe(0);
    camera.planes[3] = 0;
    choice.choose(camera, 0);
    expect(inUse(choice.list)).toEqual([{ level: 1, fade: 1 }]);
  });

  test('the camera, reach limits and other selections can change in place', () => {
    const reach = { ...REACH };
    const choice = createTreeChoice(sortPlants([row(0, 0)]), library, reach);
    const camera = view(10);
    const select = () => {
      choice.choose(camera, 0.1);
      return choice.list.revision;
    };
    const first = select();
    expect(select()).toBe(first);
    camera.eye[1]! += 0.25;
    expect(select()).toBe(first + 1);
    expect(choice.list.instances[1]).toBe(-6.25);
    camera.planes[15] = -1;
    expect(select()).toBe(first + 2);
    expect(choice.list.count).toBe(0);
    camera.planes[15] = 0;
    expect(select()).toBe(first + 3);
    expect(choice.list.count).toBe(1);
    for (const limit of Object.keys(reach) as (keyof typeof reach)[]) {
      const before = select();
      reach[limit]++;
      expect(select()).toBe(before + 1);
      expect(select()).toBe(before + 1);
    }
    choice.chooseAll(camera, 500, 500, 10, 10);
    expect(choice.list.count).toBe(0);
    select();
    expect(choice.list.count).toBe(1);
    choice.chooseOne(camera.eye, 0, 0.5);
    expect(choice.list.instances[1]).toBeLessThan(-6.25);
    select();
    expect(choice.list.instances[1]).toBe(-6.25);
    choice.setHidden(0, true);
    select();
    expect(choice.list.count).toBe(0);
    choice.setHidden(0, false);
    select();
    expect(choice.list.count).toBe(1);
  });

  test('hidden trees leave the list; the shade does not depend on the view', () => {
    const choice = createTreeChoice(sortPlants([row(0, 0), row(5, 0)]), library, REACH);
    choice.setHidden(0, true);
    choice.choose(view(0), 0.02);
    expect(choice.list.count).toBe(1);
    choice.chooseAll(view(0), 0, 0, 100, 1e6);
    expect(choice.list.count).toBe(1);
  });
});

test('a falling tree lies down, stays and sinks away', () => {
  const falling = createFallingTrees();
  falling.add(3, 1, 0);
  falling.update(1);
  expect(falling.trees[0]!.angle).toBeGreaterThan(0);
  for (let i = 0; i < 40; i++) falling.update(0.1);
  expect(falling.trees[0]!.angle).toBeCloseTo(1.42, 1);
  for (let i = 0; i < 200; i++) falling.update(0.1);
  expect(falling.trees.length).toBe(0);
});
