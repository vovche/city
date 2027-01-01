import { expect, test } from 'bun:test';
import { createCityCollision } from '../../src/drive/city-collision';
import { createCityWalker } from '../../src/drive/onfoot';
import { createWaterField } from '../../src/drive/water-field';
import { fallDamage } from '../../src/game/health';
import { BUTTON } from '../../src/game/state';

const input = { seq: 0, forward: 0, strafe: 0, yaw: 0, buttons: 0 };
function bridge(level: number | null, height = 10, bed = 0) {
  const c = createCityCollision({
    terrain: {
      x0: -30,
      z0: -30,
      cell: 60,
      n: 1,
      heights: [
        [bed, bed],
        [bed, bed],
      ],
    },
    buildings: [-3, 0].map(a => [
      a,
      -1.09,
      a + 3,
      -1.09,
      a + 3,
      -0.91,
      a,
      -0.91,
      height - 0.4,
      height + 1.2,
    ]),
    railings: [[-3, height, -1, 0, height, -1, 3, height, -1]],
    bridges: [[2.3, -10, 0, height, 10, 0, height]],
  });
  const water = createWaterField();
  water.surfaceAt = (x, z) => (x >= 0 && z < 0 ? level : null);
  // The deck is 2.3 m wide: behind it the drawn ground lies at the bed again, as in the town.
  return createCityWalker(c, water, (_, z) => (z >= -1 && z <= 1.15 ? height : bed));
}

for (const x of [-1, 0, 1])
  test(`a drop past the rail is allowed on land, at the shoreline and in water: x=${x}`, () => {
    const hero = bridge(2);
    hero.place(x, 0, 0);
    for (let i = 0; i < 30; i++) hero.step({ ...input, forward: 1 }, 1 / 60);
    expect(hero.get().z).toBeGreaterThan(-1);
    hero.step({ ...input, forward: 1, buttons: BUTTON.JUMP }, 1 / 60);
    for (let i = 0; i < 200; i++) hero.step(input, 1 / 60);
    expect(hero.get().z).toBeLessThan(-3.25);
    const fall = hero.takeFall()!;
    expect(fall.wet).toBe(x >= 0);
    expect(fall.drop).toBeCloseTo(x >= 0 ? 8 : 10, 1);
    expect(fallDamage(fall.drop, fall.wet)).toBeCloseTo(x >= 0 ? 18 : Infinity, 0);
  });

for (const water of [null, 0.3, 2])
  test(`cannot jump onto the bridge from below (water ${water})`, () => {
    const hero = bridge(water, 3);
    hero.place(1, -4, Math.PI);
    for (let i = 0; i < 120; i++) {
      const s = hero.step(
        { ...input, forward: 1, yaw: Math.PI, buttons: i % 20 ? 0 : BUTTON.JUMP },
        1 / 60,
      );
      expect(s.y).toBeLessThan(1.6);
    }
  });

test('the railing of a low deck overhead does not stop a walker below it', () => {
  const hero = bridge(null, 2.5);
  hero.place(1, -4, Math.PI);
  for (let i = 0; i < 120; i++) hero.step({ ...input, forward: 1, yaw: Math.PI }, 1 / 60);
  expect(hero.get().z).toBeGreaterThan(2);
  expect(hero.get().y).toBeLessThan(0.1);
});

test('water damage is based on the drop to the surface, not to submerged feet', () => {
  for (const [drop, damage] of [
    [4, 0],
    [5, 0],
    [7.5, 15],
    [10, 30],
    [15, 60],
  ] as const) {
    const hero = bridge(2);
    hero.teleport(1, 2 + drop, -6, 0);
    for (let i = 0; i < 140; i++) hero.step(input, 1 / 60);
    const fall = hero.takeFall()!;
    expect(fall.wet).toBeTrue();
    expect(fall.drop).toBeCloseTo(drop);
    expect(fallDamage(fall.drop, fall.wet)).toBeCloseTo(damage);
    expect(hero.takeFall()).toBeNull();
  }
});

test('a jump in the shallows does not snap up to the deck near its apex', () => {
  const hero = bridge(0.25, 1.1);
  hero.place(1, -3, Math.PI);
  for (let i = 0; i < 120; i++) {
    const p = hero.step(
      { ...input, forward: 1, yaw: Math.PI, buttons: i % 20 === 0 ? BUTTON.JUMP : 0 },
      1 / 60,
    );
    expect(p.y).toBeLessThan(0.7);
  }
});

test('a short reverse joint on the Nezalezhnosti approach uses the neighbouring span', () => {
  const c = createCityCollision({
    terrain: {
      x0: 400,
      z0: 400,
      cell: 100,
      n: 1,
      heights: [
        [15.33, 15.33],
        [15.33, 15.33],
      ],
    },
    buildings: [
      [448.89, 475.4, 449.79, 473.11, 449.96, 473.18, 449.06, 475.46, 15.06, 16.78],
      [449.79, 473.11, 449.88, 473.29, 450.03, 473.39, 449.96, 473.18, 15.18, 16.92],
      [449.88, 473.29, 451.27, 471.27, 451.42, 471.37, 450.03, 473.39, 15.32, 17.07],
    ],
    railings: [
      [448.96, 15.46, 475.43, 449.86, 15.58, 473.14, 449.94, 15.72, 473.34, 451.34, 15.87, 471.31],
    ],
  });
  const hero = createCityWalker(c, createWaterField(), () => 15.33);
  const yaw = 2.034;
  hero.place(450.34, 473.03, yaw);
  hero.step({ ...input, yaw }, 1 / 60);
  hero.step({ ...input, yaw, forward: 1, buttons: BUTTON.JUMP }, 1 / 60);
  for (let i = 0; i < 130; i++) hero.step({ ...input, yaw }, 1 / 60);
  expect(hero.get().x).toBeLessThan(449.4);
  expect(hero.get().grounded).toBeTrue();
});
