import { expect, test } from 'bun:test';
import {
  charge,
  DRAFT_CHANCE,
  intake,
  mocking,
  type IntakeStep,
} from '../../src/inspection/intake';
import { clearOfTraffic, releaseSpot } from '../../src/inspection/release';
import { EMOTES } from '../../src/ui/emotes-panel';

test('only marked gestures provoke a nearby inspector', () => {
  expect(EMOTES.filter(e => mocking(e.clip)).map(e => e.clip)).toEqual([
    'dance_chicken',
    'six_seven',
    'facepalm',
  ]);
});

function visit(age: number, draw: number, blocked = false) {
  let rolls = 0;
  const scene = intake(age, () => {
    rolls++;
    return draw;
  });
  const path: IntakeStep[] = [];
  for (let i = 0; i < 1200; i++) {
    const phase = scene.state.phase;
    if (path.at(-1) !== phase) path.push(phase);
    scene.step(0.05, !blocked, !blocked, false);
  }
  return { path, rolls };
}

test('the normal outcome calls police and collects at most the available cash', () => {
  expect(visit(45, DRAFT_CHANCE)).toEqual({
    path: ['caught', 'escort', 'board', 'journey', 'statement', 'call', 'decision', 'left'],
    rolls: 1,
  });
  expect([0, 5, 60, 860].map(charge)).toEqual([0, 5, 60, 60]);
});

test('one rare roll replaces the fine with service for adult characters only', () => {
  const draft = visit(18, DRAFT_CHANCE - 1e-6);
  expect(draft.rolls).toBe(1);
  expect(draft.path).toEqual([
    'caught',
    'escort',
    'board',
    'journey',
    'statement',
    'decision',
    'left',
  ]);
  expect(visit(17, 0).rolls).toBe(0);
  expect(visit(17, 0).path).toContain('call');
});

test('a blocked walk or missing room cannot trap the player, and paused time cannot choose an outcome', () => {
  expect(visit(30, 0.2, true)).toEqual(visit(30, 0.2));
  const scene = intake(31, () => 0.03);
  for (let i = 0; i < 30; i++) scene.step(0, true, true, true);
  expect(scene.state.phase).toBe('caught');
  for (let i = 0; i < 300 && scene.state.phase !== 'decision'; i++)
    scene.step(0.1, true, true, true);
  scene.step(0.1, true, true, true);
  expect(scene.state.phase).toBe('decision');
  scene.step(0.7, true, true, true);
  expect(scene.state.phase).toBe('left');
});

test('release avoids the occupied traffic lane and a bus parked by the kerb', () => {
  const at = { x: 0, z: 0, y: 2, yaw: 0 };
  const bus = { ...at, x: 3.71 };
  const vehicles = [{ from: bus, to: bus, length: 11.2, width: 2.55, height: 3 }];
  const spot = releaseSpot(at, 0, p => p.x > 3.5 && clearOfTraffic(p, at.y, vehicles));
  expect(spot.x).toBeGreaterThan(5.83);
  expect(clearOfTraffic(bus, 2, vehicles)).toBe(false);
  expect(clearOfTraffic(bus, 5, vehicles)).toBe(true);
});

test('release looks for a pavement before using an open verge', () => {
  const street = { x: 0, z: 0, y: 0, yaw: 0 };
  const paved = releaseSpot(street, 0, ({ x }, hard) => x > (hard ? 6 : 3));
  expect(paved.x).toBeGreaterThan(6);
  const verge = releaseSpot(street, 0, ({ x }, hard) => !hard && x > 3);
  expect(verge.x).toBeGreaterThan(3);
  expect(verge.x).toBeLessThan(4);
});
