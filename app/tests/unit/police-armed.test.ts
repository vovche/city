import { describe, expect, test } from 'bun:test';
import {
  createFireControl,
  hitChance,
  WARNING_S,
  weaponFor,
  WEAPONS,
  type FireFrame,
} from '../../src/police/armed';
import { newCall, stepCall, CALL } from '../../src/rescue/ambulance';

const frame = (over: Partial<FireFrame> = {}): FireFrame => ({
  dt: 0.1,
  stars: 4,
  compliant: false,
  speedMps: 0,
  driving: false,
  officers: [{ id: 1, distanceM: 10, exposure: 1, down: false }],
  random: () => 0,
  ...over,
});

/** All events of so many seconds. */
function run(seconds: number, over: Partial<FireFrame> = {}) {
  const control = createFireControl();
  const events = [];
  for (let t = 0; t < seconds; t += 0.1) events.push(...control.step(frame(over)).events);
  return events;
}

describe('armed police', () => {
  test('the weapon follows the stars', () => {
    expect([0, 1, 2, 3, 4, 5].map(weaponFor)).toEqual([
      null,
      'baton',
      'baton',
      'taser',
      'pistol',
      'pistol',
    ]);
  });

  test('a shout comes first and nothing is fired before it has had its time', () => {
    const events = run(WARNING_S - 0.2);
    expect(events).toEqual([{ kind: 'warn', id: 1 }]);
    expect(run(WARNING_S + 1).some(e => e.kind === 'attack' && e.hit)).toBe(true);
  });

  test('nobody fires at a player who has stopped or surrendered', () => {
    expect(run(20, { compliant: true }).filter(e => e.kind === 'attack')).toEqual([]);
  });

  test('cover, distance and speed spoil the aim', () => {
    const open = hitChance('pistol', 5, 0, 1);
    expect(hitChance('pistol', 30, 0, 1)).toBeLessThan(open);
    expect(hitChance('pistol', 5, 7, 1)).toBeLessThan(open);
    expect(hitChance('pistol', 5, 0, 1 / 3)).toBeLessThan(open);
    expect(hitChance('pistol', 5, 0, 0)).toBe(0);
    expect(hitChance('pistol', WEAPONS.pistol.reachM + 1, 0, 1)).toBe(0);
  });

  test('a car is no target for a baton', () => {
    expect(run(10, { stars: 1, driving: true })).toEqual([]);
  });

  test('a crowd of officers does not fire all at once', () => {
    const officers = [1, 2, 3, 4, 5].map(id => ({ id, distanceM: 10, exposure: 1, down: false }));
    const shots = run(10 + WARNING_S, { officers }).filter(e => e.kind === 'attack');
    expect(shots.length).toBeLessThanOrEqual(10 / 0.6 + 1);
  });
});

describe('ambulance call', () => {
  test('goes through every stage, even when a scene cannot finish', () => {
    const call = newCall();
    const seen = [call.stage];
    for (let t = 0; t < 120 && call.stage !== 'done'; t += 0.1)
      if (stepCall(call, 0.1, false)) seen.push(call.stage);
    expect(seen).toEqual([...CALL]);
  });
});
