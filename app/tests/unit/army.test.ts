import { describe, expect, test } from 'bun:test';
import { ARMS, createEngagement, type Frame, type Unit, inRange } from '../../src/army/engagement';
import { airSight, fly, launch } from '../../src/army/flight';
import { aim, deploy, drive, settle } from '../../src/army/armour';
import type { RoadRow } from '../../src/police/route';

const here = { x: 0, z: 0 };
function scenario() {
  const fight = createEngagement();
  const shots: Unit[] = [],
    hits: number[] = [];
  const frame: Frame = {
    dt: 0.05,
    stars: 4,
    player: here,
    velocity: here,
    canSee: () => true,
    muzzle: () => ({ x: 4, y: 3, z: -18 }),
    fired: shot => shots.push(shot.unit),
    landed: (_, damage) => hits.push(damage),
  };
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / frame.dt); i++) fight.step(frame);
  };
  return { fight, frame, shots, hits, run };
}

describe('army escalation', () => {
  test('two stars never dispatch a weapon, four alternate both with warning and reload time', () => {
    const { fight, frame, run, hits, shots } = scenario();
    frame.stars = 2;
    run(30);
    expect(fight.current()).toBeNull();
    frame.stars = 4;
    run(2);
    expect(shots).toEqual([]);
    run(0.5);
    expect(fight.current()?.phase).toBe('track');
    run(1.7);
    expect(shots).toEqual([]);
    expect(fight.current()?.phase).toBe('locked');
    run(0.65);
    expect(fight.current()?.phase).toBe('flight');
    expect(hits.length).toBe(0);
    run(8.7);
    expect(hits).toEqual([ARMS.tank.damage, ARMS.helicopter.damage]);
    expect(shots).toEqual(['tank', 'helicopter']);
  });
  test('three stars deploy only armoured cars, ordering the next gun behind the current warning', () => {
    const { fight, frame, run, hits, shots } = scenario();
    frame.stars = 3;
    frame.canSee = unit => {
      expect(['carrier', 'escort']).toContain(unit);
      return true;
    };
    run(3.55);
    expect(fight.current()).toMatchObject({ unit: 'carrier', phase: 'locked' });
    run(8.7);
    expect(shots).toEqual(['carrier', 'escort']);
    expect(hits).toEqual([ARMS.carrier.damage, ARMS.escort.damage]);
    frame.stars = 2;
    run(12);
    expect(shots).toHaveLength(2);
  });
  test('dropping from four to three cancels the heavy salvo even in flight', () => {
    for (const unit of ['tank', 'helicopter'] as const) {
      const { fight, frame, run, hits, shots } = scenario();
      frame.canSee = u => u === unit;
      run(2.28 + ARMS[unit].warningS);
      expect(fight.current()?.phase).toBe('flight');
      frame.stars = 3;
      run(0.35);
      expect(fight.current()).toBeNull();
      expect(hits).toHaveLength(0);
      frame.canSee = () => true;
      run(4);
      expect(shots).toEqual([unit, 'carrier']);
    }
  });
  test('all four take turns without overlapping at five stars', () => {
    const { frame, run, shots } = scenario();
    frame.stars = 5;
    run(21);
    expect(shots.slice(0, 4)).toEqual(['tank', 'helicopter', 'carrier', 'escort']);
  });
  test('lead is capped and a last-second turn evades the entire blast', () => {
    const { fight, frame, run, hits } = scenario();
    frame.velocity = { x: 96, z: 0 };
    run(4);
    expect(fight.current()?.target.x).toBe(6);
    frame.player = { x: 0, z: -5 };
    run(1);
    expect(fight.current()?.target).toEqual({ x: 6, z: 0 });
    run(1);
    expect(hits).toEqual([0]);
  });
  test('a wall, surrender or cooling cancels even a projectile in flight', () => {
    for (const event of ['cover', 'surrender', 'cooling']) {
      const { fight, frame, run, hits, shots } = scenario();
      run(4.95);
      expect(shots).toEqual(['tank']);
      if (event === 'cover') frame.canSee = () => false;
      if (event === 'surrender') frame.player = null;
      if (event === 'cooling') frame.stars = 2;
      run(5);
      expect(hits.length).toBe(0);
      expect(fight.current()).toBeNull();
      expect(shots.length).toBe(1);
    }
  });
  test('one visible weapon is enough, and a higher level shortens only the reload', () => {
    const intervals = [];
    for (const stars of [3, 4, 5]) {
      const { frame, run, shots } = scenario();
      frame.stars = stars;
      frame.canSee = u => u === 'carrier';
      run(4);
      expect(shots).toEqual([]);
      let elapsed = 4;
      while (shots.length < 2 && elapsed < 20) {
        run(frame.dt);
        elapsed += frame.dt;
      }
      expect(shots.length).toBe(2);
      expect(shots.every(u => u === 'carrier')).toBe(true);
      intervals.push(elapsed);
    }
    expect(intervals[1]!).toBeLessThan(intervals[0]!);
    expect(intervals[2]!).toBeLessThan(intervals[1]!);
  });
  test('armour has a blind zone close to the hull', () => {
    expect(inRange('tank', here, { x: 2, z: 5 })).toBe(false);
    expect(inRange('tank', here, { x: 0, z: 101 })).toBe(false);
    expect(inRange('helicopter', here, here)).toBe(true);
  });
});

describe('pursuit mobility', () => {
  const line: RoadRow[] = [
    [
      'primary',
      [
        [0, -300],
        [0, 300],
      ],
    ],
  ];
  const goal = { ...here, yaw: 0 };
  test('an approaching tank takes its own lane on an unbroken road, never on a path or a busy lane', () => {
    expect(deploy(line, goal, () => true)).toMatchObject({ x: -1.78, z: -71 });
    expect(deploy(line, goal, p => p.z > 0)?.z).toBe(71);
    expect(deploy(line, goal, () => false)).toBeNull();
    expect(deploy([['footway', line[0]![1]]], goal, () => true)).toBeNull();
  });
  test('tread motion follows real distance and clearance, body and sight can face different ways', () => {
    const t = deploy(line, goal, () => true)!;
    drive(t, 0.1, goal, true, line, () => true);
    expect((t.leftM + t.rightM) / 2).toBeCloseTo(t.speed * 0.1);
    expect(t.leftM).not.toBe(t.rightM);
    const position = t.z;
    const track = t.leftM;
    drive(t, 0.1, goal, true, line, () => false);
    expect(t.z).toBe(position);
    expect(t.leftM).toBe(track);
    expect(t.speed).toBe(0);
    expect(t.vz).toBe(0);
    const yaw = t.yaw;
    aim(t, 0.3, { x: -25, z: -60 }, 1);
    expect(t.yaw).toBe(yaw);
    expect(t.bearing).not.toBe(yaw);
    settle(t, (_x, z) => 3 + z * 0.04);
    expect(t.y).toBeCloseTo(3 + t.z * 0.04);
    expect(t.pitch).toBeCloseTo(0.04);
  });
  test('a close car fits under the barrel even when approaching at speed', () => {
    const tank = deploy(line, goal, () => true)!;
    tank.elevation = -0.114;
    for (let i = 0; i < 18; i++) aim(tank, 1 / 60, { x: tank.x, z: tank.z + 12 - i * 0.42 }, 0.5);
    expect(tank.elevation).toBeGreaterThan(0.18);
  });

  test('the aircraft slows into its orbit and leaves the search periodically', () => {
    const f = launch(here, 0, 10);
    let nearest = Infinity;
    for (let i = 0; i < 240; i++) {
      const { x, z } = f;
      fly(f, 0.1, here, false, 10, 20);
      const d = Math.hypot(f.x - x, f.z - z);
      expect(d).toBeLessThan(3.001);
      nearest = Math.min(nearest, Math.hypot(f.x, f.z));
    }
    expect(nearest).toBeLessThan(65);
    expect(f.searching).toBe(false);
    for (let i = 0; i < 118; i++) fly(f, 0.1, here, false, 10, 20);
    expect(f.searching).toBe(true);
    expect(Math.hypot(f.x, f.z)).toBeGreaterThan(90);
  });
  test('a nearby wall screens an aircraft, a shed far down the sight line does not', () => {
    const air = { x: 35, y: 36, z: 0 },
      at = { ...here, y: 1 };
    expect(airSight(air, at, x => (x > 2 && x < 6 ? 10 : null))).toBe(false);
    expect(airSight(air, at, x => (x > 22 && x < 28 ? 10 : null))).toBe(true);
  });
});
