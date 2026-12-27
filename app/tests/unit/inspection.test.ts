import { expect, test } from 'bun:test';
import { createArmCollision } from '../../src/drive/drive-arms';
import { createPostArm } from '../../src/inspection/arm';
import { CHECK_S, newEncounter, stepEncounter, type Visit } from '../../src/inspection/encounter';
import { delivery, local, offset, roadside, type Ground } from '../../src/inspection/roadside';
import { outfitOf } from '../../src/render/avatars/player-outfit';
import { PATTERN } from '../../src/render/avatars/crowd-pattern';
import { characterAge } from '../../src/render/avatars/character-age';
import {
  loadLook,
  lookForRoom,
  normalizeLook,
  saveLook,
} from '../../src/render/avatars/player-look';
import { checkpointKit } from '../../src/render/inspection/barrier';
import { panelVan } from '../../src/render/inspection/van';
import { createArmScanner } from '../../src/traffic/traffic-arms';
import { inspectionText, years } from '../../src/ui/inspection-hud';

const straight = [
  [
    'secondary',
    [
      [0, 120],
      [0, -100],
    ],
  ],
] as const;
const highway = { x: 1.55, z: 75, yaw: 0 };
const ground: Ground = ({ x }, _, road) => (road && Math.abs(x) > 3.6 ? null : 0);
const visit: Visit = {
  age: 25,
  still: true,
  near: true,
  officerHere: true,
  presented: false,
  passed: false,
  metresToDrop: 99,
};
function inspected(age: number) {
  const state = newEncounter();
  stepEncounter(state, visit, 0.5);
  stepEncounter(state, visit, 0.8);
  expect(state.phase).toBe('card');
  stepEncounter(state, { ...visit, age, presented: true }, 0.1);
  expect(state.phase).toBe('checking');
  stepEncounter(state, { ...visit, age }, CHECK_S + 0.01);
  return state;
}

test('character age survives local saves but neither room payload contains it', () => {
  let data = '';
  const storage = {
    getItem: () => data,
    setItem: (_: string, value: string) => {
      data = value;
    },
  };
  const look = normalizeLook({ body: 'woman', age: 26 });
  saveLook(look, storage);
  expect(characterAge(loadLook(storage))).toBe(26);
  expect(lookForRoom(look)).not.toHaveProperty('age');
  expect(lookForRoom(look, true)).not.toHaveProperty('age');
  for (const body of ['girl', 'girl13', 'youth', 'boy'] as const) {
    const small = normalizeLook({ body, age: 39 });
    expect(small.age).toBeUndefined();
    expect(characterAge(small)).toBeLessThan(18);
  }
  expect(characterAge({ body: 'man', age: 2 })).toBe(characterAge({ body: 'man' }));
  expect(years(21)).toBe('21 рік');
  expect(years(22)).toBe('22 роки');
  expect(years(13)).toBe('13 років');
});

test('the officer waits for a stop, proximity and an explicit ID action', () => {
  const state = newEncounter();
  stepEncounter(state, { ...visit, still: false, presented: true }, 2);
  expect(state.phase).toBe('waiting');
  stepEncounter(state, visit, 0.4);
  stepEncounter(state, { ...visit, officerHere: false, presented: true }, 2);
  expect(state.phase).toBe('approach');
  stepEncounter(state, visit, 0.6);
  stepEncounter(state, visit, 1);
  expect(state.phase).toBe('card');
  stepEncounter(state, { ...visit, presented: true }, 0.1);
  stepEncounter(state, { ...visit, near: false }, CHECK_S);
  expect(state.phase).toBe('waiting');
  stepEncounter(state, { ...visit, passed: true }, 0.2);
  expect(state.phase).toBe('away');
});

test('a change of character during the check invalidates the shown ID', () => {
  const state = newEncounter();
  stepEncounter(state, visit, 1);
  stepEncounter(state, visit, 1);
  stepEncounter(state, { ...visit, presented: true, age: 32 }, 1);
  stepEncounter(state, visit, CHECK_S);
  expect(state.phase).toBe('approach');
  stepEncounter(state, { ...visit, officerHere: false }, 9);
  expect(state.phase).toBe('away');
});

test('25 passes, 26 starts a three-stop service assignment followed by free play', () => {
  for (const age of [13, 16, 24, 25]) expect(inspected(age).phase).toBe('cleared');
  const state = inspected(26);
  expect(state.phase).toBe('enlisted');
  stepEncounter(state, visit, 3);
  expect(state.phase).toBe('duty');
  for (let i = 0; i < 3; i++) {
    state.drop = delivery(highway, ground);
    stepEncounter(state, { ...visit, metresToDrop: 2 }, 1);
    stepEncounter(state, { ...visit, still: false, metresToDrop: 2 }, 1);
    expect(state.stopped).toBe(0);
    expect(state.delivered).toBe(i);
    stepEncounter(state, { ...visit, metresToDrop: 2 }, 2);
    expect(state.delivered).toBe(i + 1);
    expect(state.drop).toBeNull();
  }
  expect(state.phase).toBe('released');
  stepEncounter(state, visit, 5);
  expect(state.phase).toBe('away');
});

test('no valid delivery spot cannot trap a player in service', () => {
  const state = inspected(45);
  stepEncounter(state, visit, 3);
  expect(delivery(highway, () => null)).toBeNull();
  stepEncounter(state, visit, 123);
  expect(state.phase).toBe('released');
  expect(state.delivered).toBe(0);
});

test('the stop uses the right lane on both headings, keeps the van off it and rejects cross streets', () => {
  for (const direction of [0, Math.PI]) {
    const p = { ...highway, yaw: direction, z: direction ? -60 : 75 };
    const post = roadside(straight, p, true, 13, 'gate', ground)!;
    expect(local(p, post.stop).ahead).toBeCloseTo(58);
    expect(local(post.stop, post.van).side).toBeGreaterThan(3);
    expect(post.stop.x).toBeCloseTo(direction ? -1.65 : 1.65);
    const check = offset(post.stop, 1, 7);
    expect(local(post.stop, check).ahead).toBeCloseTo(7);
  }
  expect(
    roadside(
      [
        ...straight,
        [
          'primary',
          [
            [-26, 17],
            [26, 17],
          ],
        ],
      ],
      highway,
      true,
      10,
      'gate',
      ground,
    )?.stop.z,
  ).not.toBe(17);
  expect(roadside(straight, highway, true, 10, 'gate', ({ x }) => (x > 3 ? null : 0))).toBeNull();
  const post = roadside(straight, highway, false, 0, 'van', ground)!;
  expect(post.kind).toBe('van');
  expect(local(post.van, post.guard).side).toBeLessThan(-1);
});

test('railway barriers, the player and other drivers agree while the checkpoint arm lifts', () => {
  const gate = createPostArm({ x: 1.65, z: 0, yaw: 0 });
  const obstacles = gate.alongside({ onDeck: slot => slot === 7, forEachArm: () => {} });
  expect(obstacles.onDeck(7, 0, 0)).toBe(true);
  expect(obstacles.onDeck(-1, 0, 0)).toBe(false);
  const traffic = createArmScanner();
  const driver = createArmCollision();
  driver.setObstacles(obstacles);
  expect(traffic.scan(obstacles, 1.65, 7, 0, -1)).toBeCloseTo(7);
  expect(traffic.scan(obstacles, -1.65, 7, 0, -1)).toBe(Infinity);
  expect(driver.collide(1.65, 2.38, 1.65, 2.05).stopped).toBe(true);
  gate.move(0.1, true, 3);
  expect(gate.raised).toBeLessThan(0.1);
  expect(gate.down).toBe(true);
  gate.move(2, true, 3);
  expect(gate.raised).toBe(1);
  expect(gate.down).toBe(false);
  expect(driver.collide(1.65, 2.38, 1.65, 2.05).stopped).toBe(false);
  expect(traffic.scan(obstacles, 1.65, 7, 0, -1)).toBe(Infinity);
});

test('the card gives the consequence before confirmation and route arrows follow the heading', () => {
  const state = newEncounter();
  state.phase = 'card';
  expect(inspectionText(state, 'gate', 26, 0, 0, true)?.hint).toContain('служба');
  expect(inspectionText(state, 'gate', 25, 0, 0, true)?.hint).not.toContain('служба');
  state.phase = 'duty';
  state.drop = delivery(highway, ground);
  expect(inspectionText(state, 'gate', 26, 20, -Math.PI / 2, true)?.detail).toBe('← 20 м');
});

test('the complete kit has finite indexed geometry and fits the single-encounter budget', () => {
  let count = 0;
  for (const mesh of Object.values({ ...panelVan(), ...checkpointKit() })) {
    count += mesh.indices!.length / 3;
    expect(Array.from(mesh.positions!).every(Number.isFinite)).toBe(true);
    expect(Array.from(mesh.normals!).every(Number.isFinite)).toBe(true);
    expect(Math.max(...mesh.indices!)).toBeLessThan(mesh.positions!.length / 3);
  }
  expect(count).toBeLessThan(11_000);
});

test('the field outfit is temporary, adult-only and independent of a civilian print', () => {
  const saved = normalizeLook({ body: 'woman', age: 26, print: 1 });
  const plain = outfitOf(saved);
  expect(outfitOf(saved, 'field').pattern).toBe(PATTERN.field);
  expect(outfitOf(saved, 'police').pattern).toBe(PATTERN.plain);
  expect(outfitOf(normalizeLook({ body: 'youth' }), 'field').pattern).not.toBe(PATTERN.field);
  expect(outfitOf(saved)).toEqual(plain);
  expect(normalizeLook({ ...saved, uniform: 'field' })).toEqual(saved);
});

test('parking leaves walking space beyond a kerb and refuses a twisted wheel contact', () => {
  const kerb: Ground = ({ x }) => (x > 3.32 ? -0.12 : 0);
  const post = roadside(straight, highway, true, 10, 'gate', kerb)!;
  expect(post.van.x - 0.96 - 3.32).toBeGreaterThan(1.6);
  const twist: Ground = ({ x }, radius) => (x > 3 && radius === 0.31 ? 0.25 : 0);
  expect(roadside(straight, highway, true, 10, 'gate', twist)).toBeNull();
});
