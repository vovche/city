import { describe, expect, test } from 'bun:test';
import { createBungeePlay } from '../../src/app/bungee-play';
import type { Session } from '../../src/app/session';
import {
  along,
  CLEAR_OUT_M,
  cordFor,
  cordLine,
  EDGE,
  FLOOR_M,
  hangingAt,
  leap,
  PLATFORM,
  rigAt,
  rigOf,
  SPARE_M,
  STAIRS,
  stepJumper,
  stretchOf,
  TIP,
  WAY_UP,
  yawOut,
} from '../../src/drive/bungee';

/** Measured on the map of Kamianets: the pavement of the bridge and the bank under the jump, m. */
const PAVEMENT_Y = 45.2;
const BANK_Y = 0.1;
const edge = rigAt(EDGE[0], EDGE[1], FLOOR_M, PAVEMENT_Y);
const tip = rigAt(...TIP, PAVEMENT_Y);
const still = () => ({ x: 0, z: 0 });
type Push = (t: number) => { x: number; z: number };

function jump(push: Push = still, surface = BANK_Y, dt = 1 / 60, seconds = 26) {
  const cord = cordFor(tip, edge.y, surface);
  const j = leap(edge);
  const path: { t: number; y: number; out: number; along: number }[] = [];
  for (let t = 0; t < seconds; t += dt) {
    stepJumper(j, cord, push(t), dt);
    const [a, out] = rigOf(j.x, j.z);
    path.push({ t, y: j.y, out, along: a });
  }
  return { j, cord, path };
}

describe('bungee', () => {
  test('the platform is outside the railing and leaves the pavement open', () => {
    expect(PLATFORM.inner).toBeGreaterThanOrEqual(9.5);
    // The pavement is from 7.2 to 9.7 m off the axis.
    expect(STAIRS.inner - 7.2).toBeGreaterThan(1.4);
    expect(Math.hypot(edge.x - 273, edge.z - 1871.1)).toBeCloseTo(12, 1);
  });

  test('the cord follows the height of the bridge: the ground stays out of reach', () => {
    for (const surface of [BANK_Y, 10, 20, -5]) {
      const { j } = jump(still, surface);
      const fingers = j.lowestY - 2.1 - surface;
      expect(fingers).toBeGreaterThan(SPARE_M - 0.2);
      expect(fingers).toBeLessThan(SPARE_M + 5);
    }
  });

  test('no swinging reaches the ground or the bridge', () => {
    const ways: Push[] = [
      () => ({ x: 1, z: 0 }),
      () => ({ x: 0.82, z: 0.58 }),
      () => ({ x: -0.82, z: -0.58 }),
      t => ({ x: Math.sign(Math.sin(t * 0.7)), z: 0 }),
      t => ({ x: 0.82 * Math.sign(Math.sin(t * 0.6)), z: 0.58 * Math.sign(Math.sin(t * 0.6)) }),
      t => ({ x: 0, z: Math.sign(Math.cos(t * 0.55)) }),
    ];
    for (const way of ways) {
      const { j, path } = jump(way);
      expect(j.lowestY - 2.1 - BANK_Y).toBeGreaterThan(SPARE_M - 1);
      for (const { y, out, along: a } of path) {
        expect(y).toBeLessThan(PAVEMENT_Y + FLOOR_M + 0.3);
        if (y > PAVEMENT_Y - 6.9 && y < edge.y - 2) expect(out).toBeGreaterThan(CLEAR_OUT_M - 0.9);
        // The race flies 45 m away, under the middle of the bridge.
        expect(Math.hypot(a, out - TIP[1])).toBeLessThan(18);
      }
    }
  });

  test('it bounces a few times, lower each time', () => {
    const { j, path } = jump();
    expect(j.bounces).toBeGreaterThanOrEqual(3);
    const tops = path.filter(
      (p, i) => i > 0 && p.y > path[i - 1]!.y && p.y > (path[i + 1]?.y ?? p.y),
    );
    expect(tops.length).toBeGreaterThanOrEqual(3);
    // The first point is the leap itself.
    const bounces = tops.filter(p => p.t > 1);
    for (let i = 1; i < bounces.length; i++)
      expect(bounces[i]!.y).toBeLessThan(bounces[i - 1]!.y + 0.5);
    expect(bounces[0]!.y).toBeLessThan(PAVEMENT_Y - 4);
    expect(bounces[0]!.y).toBeGreaterThan(20);
  });

  test('a slow phone jumps as deep as a fast one', () => {
    const fast = jump(still, BANK_Y, 1 / 144).j.lowestY;
    expect(Math.abs(jump(still, BANK_Y, 0.1).j.lowestY - fast)).toBeLessThan(0.1);
  });

  test('the walk passes over the railing and comes to the edge', () => {
    const line = WAY_UP.map(([a, o, u]) => rigAt(a, o, u, PAVEMENT_Y));
    let last = along(line, 0);
    for (let m = 0.05; !last.done; m += 0.05) {
      const next = along(line, m);
      expect(Math.hypot(next.x - last.x, next.y - last.y, next.z - last.z)).toBeLessThan(0.1);
      const out = rigOf(next.x, next.z)[1];
      if (out > 9.5) expect(next.y).toBeGreaterThan(PAVEMENT_Y + 1.06);
      last = next;
    }
    expect(last.x).toBeCloseTo(edge.x);
    expect(last.y).toBeCloseTo(edge.y);
  });

  test('the body stands on its feet, then hangs by them', () => {
    const up = hangingAt(edge, tip, 0, yawOut);
    expect(up.head[1]).toBeCloseTo(1);
    const low = rigAt(TIP[0], TIP[1], -30, PAVEMENT_Y);
    const down = hangingAt(low, tip, 1, yawOut);
    expect(down.head[1]).toBeCloseTo(-1);
    for (const turned of [0, 0.2, 0.5, 0.8, 1]) {
      const { head, face } = hangingAt(rigAt(1, 15, -20, PAVEMENT_Y), tip, turned, 1);
      expect(Math.hypot(...head)).toBeCloseTo(1);
      expect(Math.hypot(...face)).toBeCloseTo(1);
      expect(head[0] * face[0] + head[1] * face[1] + head[2] * face[2]).toBeCloseTo(0);
    }
  });

  test('the cord is a loop while slack and a line under load', () => {
    const { rest } = cordFor(tip, edge.y, BANK_Y);
    const loop = cordLine(tip, edge, rest, 29);
    expect(Math.min(...loop.map(p => p.y))).toBeLessThan(edge.y - 5);
    const low = rigAt(TIP[0], TIP[1], -35, PAVEMENT_Y);
    expect(stretchOf(low, { tip, rest, pull: 1 })).toBeGreaterThan(0);
    for (const p of cordLine(tip, low, rest, 9)) expect(p.x).toBeCloseTo(tip.x);
  });
});

test('another town has no bungee', () => {
  // The page of the tests has no address, so the town is Okhtyrka.
  const play = createBungeePlay({} as Session);
  play.frame(1);
  expect(play.busy()).toBe(false);
  expect(play.prompt(null)).toBe(false);
  expect(play.toggle()).toBe(false);
  expect(play.debug).toBeUndefined();
});
