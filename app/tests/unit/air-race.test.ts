import { expect, test } from 'bun:test';
import { byLan, crossLan, hitsLan } from '../../src/drive/strimka-lan';
import {
  createRace,
  FINISH_WEST_M,
  flyRace,
  GATES,
  MISSED_S,
  nextGate,
  placeNow,
  placeOf,
  poseAt,
  RINGS,
  ringsTaken,
  RIVALS,
  rivalFlight,
  throughRing,
  totalS,
  TRACK_DT_S,
  type Flyer,
} from '../../src/game/air-race';

const FLIGHTS = RIVALS.map(rivalFlight);
const DT = 1 / 30;
const at = (along: number, west: number, y: number): Flyer => ({ ...byLan(along, west), y });

/** Flies straight from one point to the next at 12 m/s. */
function fly(points: readonly Flyer[]) {
  const race = createRace();
  const news: string[] = [];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 12 / DT);
    const mix = (k: number): Flyer => ({
      x: a.x + ((b.x - a.x) * k) / steps,
      y: a.y + ((b.y - a.y) * k) / steps,
      z: a.z + ((b.z - a.z) * k) / steps,
    });
    for (let k = 1; k <= steps; k++) news.push(...flyRace(race, mix(k - 1), mix(k), DT));
  }
  return { race, news };
}
const start = at(195, -320, 44);
const end = at(272, FINISH_WEST_M + 20, 10);

test('through every gate and under the bridge: the race is done without a fine', () => {
  const { race, news } = fly([start, ...GATES, end]);
  expect(news).toEqual(['ring', 'ring', 'under', 'ring', 'finish']);
  expect(ringsTaken(race)).toBe(RINGS);
  expect(totalS(race)).toBe(race.timeS);
  expect(race.end).toBe('done');
});

test('straight under the bridge past the rings costs their seconds', () => {
  const { race } = fly([at(206, -60, 20), at(206, 60, 20), at(200, FINISH_WEST_M + 5, 10)]);
  expect(race.end).toBe('done');
  expect(totalS(race)).toBeCloseTo(race.timeS + RINGS * MISSED_S, 6);
});

test('over the bridge or beside its legs is not a race, whatever else was flown', () => {
  const over = fly([start, at(206, -60, 60), at(206, 60, 60), end]);
  expect(over.news).toContain('over');
  expect(over.race.end).toBe('void');
  const beside = fly([start, at(100, -60, 50), at(100, 60, 30), end]);
  expect(beside.news).toContain('beside');
  expect(beside.race.end).toBe('void');
});

test('one may turn round after a miss and go under', () => {
  const { race, news } = fly([
    at(206, -60, 60),
    at(206, 60, 60),
    at(206, -60, 30),
    at(206, 60, 30),
    end,
  ]);
  expect(news.filter(item => item !== 'ring')).toEqual(['over', 'under', 'finish']);
  expect(race.end).toBe('done');
});

test('back under the bridge from the west does not count', () => {
  const { race } = fly([at(206, 60, 30), at(206, -60, 30)]);
  expect(race.passed.some(Boolean)).toBe(false);
});

test('a ring counts on the way through it only', () => {
  const ring = GATES[0]!;
  const near = (ahead: number, up = 0): Flyer => ({
    x: ring.x + ring.dx * ahead,
    y: ring.y + up,
    z: ring.z + ring.dz * ahead,
  });
  expect(throughRing(ring, near(-2), near(2))).toBe(true);
  expect(throughRing(ring, near(2), near(-2))).toBe(false);
  expect(throughRing(ring, near(-2, 20), near(2, 20))).toBe(false);
});

test('the arrow leads to the bridge until it is behind, then on to the finish', () => {
  const race = createRace();
  expect(nextGate(race, start)).toBe(0);
  expect(GATES[nextGate(race, at(206, 30, 60))]!.kind).toBe('bridge');
  race.passed[2] = true;
  expect(nextGate(race, at(206, 30, 20))).toBe(3);
  expect(GATES[nextGate(race, at(240, 120, 15))]!.kind).toBe('finish');
});

test('the rivals take every ring and the bridge, touch nothing and are not equal', () => {
  const times = FLIGHTS.map(({ finishS }) => finishS);
  for (const time of times) {
    expect(time).toBeGreaterThan(35);
    expect(time).toBeLessThan(60);
  }
  expect([...times].sort((a, b) => b - a)).toEqual(times);
  expect(times[0]! - times[2]!).toBeGreaterThan(4);
  for (const { poses } of FLIGHTS) {
    const passes = poses.slice(1).map((pose, i) => crossLan(poses[i]!, pose));
    expect(passes.filter(Boolean)).toEqual(['under']);
    for (const { x, y, z } of poses) expect(hitsLan(x, z, y, y + 2.5, 1)).toBe(false);
    for (const ring of GATES.filter(({ kind }) => kind === 'ring'))
      expect(poses.slice(1).some((pose, i) => throughRing(ring, poses[i]!, pose))).toBe(true);
  }
});

test('the gliders of the rivals keep apart', () => {
  let nearest = Infinity;
  for (let t = 0; t < 40; t += 0.1) {
    const poses = FLIGHTS.map(flight => poseAt(flight, t)!);
    for (let i = 0; i < poses.length; i++)
      for (let j = 0; j < i; j++) {
        const [a, b] = [poses[i]!, poses[j]!];
        nearest = Math.min(nearest, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
      }
  }
  expect(nearest).toBeGreaterThan(3);
});

test('places: by the clock at the end, by the way down the canyon in the air', () => {
  const [galia, , oksana] = FLIGHTS as [(typeof FLIGHTS)[0], unknown, (typeof FLIGHTS)[0]];
  expect(placeOf(oksana.finishS - 1, FLIGHTS)).toBe(1);
  expect(placeOf(galia.finishS + 1, FLIGHTS)).toBe(4);
  expect(placeNow(at(230, 100, 20), 20, FLIGHTS)).toBe(1);
  expect(placeNow(start, 20, FLIGHTS)).toBe(4);
  expect(poseAt(galia, galia.poses.length * TRACK_DT_S + 1)).toBeNull();
});
