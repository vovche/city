import { expect, test } from 'bun:test';
import { GLIDER, gliderOn, landingDrop, stepGlider, type GliderAir } from '../../src/drive/glider';
import { HOME_THERMAL, liftAt, THERMAL_CEILING_M, thermalsNear } from '../../src/drive/thermals';

const DT = 1 / 30;
/** A 20 m roof for x > 0, open ground west of it, still air. */
const air: GliderAir = {
  floorAt: (x, _z, limit) => (x > 0 && 20 <= limit ? 20 : 0),
  liftAt: () => 0,
  hit: () => null,
};
/** Yaw of a pilot heading west. */
const WEST = Math.PI / 2;

function glide(from: number, distance: number, forward = 0) {
  const s = gliderOn(0, from, 0, WEST);
  s.flying = true;
  s.speed = GLIDER.trim;
  while (-s.x < distance) {
    const end = stepGlider(s, { forward, strafe: 0 }, { ...air, floorAt: () => 0 }, DT);
    if (end) return null;
  }
  return s;
}

test('one runs on the roof and is in the air past its edge', () => {
  const s = gliderOn(8, 20, 0, WEST);
  for (let i = 0; i < 30 * 3; i++) stepGlider(s, { forward: 1, strafe: 0 }, air, DT);
  expect(s.flying).toBe(true);
  expect(s.x).toBeLessThan(0);
  expect(s.y).toBeLessThan(20);
  // Still holding forward from the run: no dive yet.
  expect(s.speed).toBeLessThan(GLIDER.trim + 0.5);
});

test('it glides about ten metres for one, and a dive is faster and steeper', () => {
  const level = glide(100, 500)!;
  expect(100 - level.y).toBeGreaterThan(35);
  expect(100 - level.y).toBeLessThan(60);
  const dive = glide(100, 500, 1)!;
  expect(dive.speed).toBeGreaterThan(19);
  expect(dive.y).toBeLessThan(level.y - 30);
});

test('the speed of a dive pays back as height', () => {
  const s = glide(100, 300, 1)!;
  const low = s.y;
  for (let i = 0; i < 45; i++) stepGlider(s, { forward: -1, strafe: 0 }, air, DT);
  expect(s.y).toBeGreaterThan(low);
});

test('a flared landing is soft, a dive into the ground is not', () => {
  expect(landingDrop(GLIDER.slow, 1.5)).toBe(0);
  expect(landingDrop(GLIDER.trim, 1.2)).toBe(0);
  expect(landingDrop(22, 8)).toBeGreaterThan(5);
});

test('the thermal by the roof is within reach of it, and circling in a column climbs', () => {
  const flat = () => 0;
  const s = glide(27, Math.hypot(845.4 - HOME_THERMAL.x, 0))!;
  expect(s.y).toBeGreaterThan(10);
  const up = gliderOn(HOME_THERMAL.x + 18, 30, HOME_THERMAL.z, 0);
  up.flying = true;
  up.speed = GLIDER.trim;
  const lifted = {
    ...air,
    floorAt: () => 0,
    liftAt: (x: number, y: number, z: number) => liftAt(x, y, z, flat),
  };
  for (let i = 0; i < 30 * 40; i++) stepGlider(up, { forward: 0, strafe: -0.8 }, lifted, DT);
  expect(up.y).toBeGreaterThan(75);
  expect(up.y).toBeLessThan(THERMAL_CEILING_M + 5);
});

test('from every column the next is a glide with half the height to spare, and none crowd', () => {
  for (const from of thermalsNear(0, 0, 2500)) {
    const others = thermalsNear(from.x, from.z, 900).filter(
      t => t !== from && (t.x !== from.x || t.z !== from.z),
    );
    const nearest = Math.min(...others.map(t => Math.hypot(t.x - from.x, t.z - from.z)));
    expect(nearest).toBeGreaterThan(120);
    expect(nearest).toBeLessThan(550);
    expect(glide(THERMAL_CEILING_M, nearest)!.y).toBeGreaterThan(THERMAL_CEILING_M / 2);
  }
});
