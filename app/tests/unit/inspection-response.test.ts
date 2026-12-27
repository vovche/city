import { test, expect } from 'bun:test';
import { createDemand, DOCUMENT_S, RETURN_S, type DemandFrame } from '../../src/inspection/demand';
import { newEncounter } from '../../src/inspection/encounter';
import { createFireControl, type FireFrame } from '../../src/police/armed';
import { inspectionText } from '../../src/ui/inspection-hud';

const waiting: DemandFrame = {
  phase: 'waiting',
  kind: 'gate',
  queued: false,
  paused: false,
  driving: true,
  ahead: -12,
  distance: 12,
  side: 0,
  height: 0,
};
const card: DemandFrame = { ...waiting, phase: 'card', ahead: -2.3, distance: 2.3 };
const leaving = { ...waiting, ahead: -17, distance: 17 };

test('only an actual call makes a player liable to a refusal', () => {
  for (const change of [
    { driving: false },
    { height: 2.1 },
    { ahead: 3 },
    { side: 12 },
    { distance: 36 },
  ]) {
    const demand = createDemand();
    expect(demand.step(1, { ...waiting, ...change })).toBe(false);
    expect(demand.notice).toBeNull();
    expect(demand.step(10, { ...leaving, distance: 55 })).toBe(false);
    expect(demand.notice).toBeNull();
  }
  const mobile = createDemand();
  mobile.step(0.1, { ...waiting, kind: 'van', distance: 18 });
  expect(mobile.notice).toBeNull();
  mobile.step(0.1, { ...card, driving: false, kind: 'van' });
  expect(mobile.step(RETURN_S, { ...leaving, driving: false, kind: 'van' })).toBe(true);
});

test('returning in time prevents a pursuit, running through the line gives one alert', () => {
  const d = createDemand();
  d.step(1, waiting);
  d.step(0.25, { ...waiting, distance: 5, ahead: -5 });
  expect(d.step(RETURN_S - 0.5, leaving)).toBe(false);
  expect(d.notice?.kind).toBe('return');
  expect(d.notice?.seconds).toBeCloseTo(0.5);
  d.step(0.75, card);
  expect(d.notice?.kind).toBe('card');
  const past = { ...waiting, ahead: 4, distance: 4 };
  expect(d.step(RETURN_S - 0.5, past)).toBe(false);
  expect(d.step(0.5, past)).toBe(true);
  expect(d.step(100, past)).toBe(false);
});

test('long queues and an officer walking to the window consume no response time', () => {
  const d = createDemand();
  expect(d.step(60, { ...waiting, queued: true })).toBe(false);
  expect(d.step(8, { ...waiting, phase: 'approach' })).toBe(false);
  expect(d.step(60, { ...waiting, phase: 'away' })).toBe(false);
  expect(d.notice).toBeNull();
  const bypass = createDemand();
  bypass.step(5, { ...waiting, queued: true });
  expect(bypass.step(RETURN_S, { ...waiting, queued: true, ahead: 5 })).toBe(true);
});

test('a paused countdown resumes exactly where it left off and the last usable frame still accepts ID', () => {
  const d = createDemand();
  d.step(DOCUMENT_S - 0.1, card);
  expect(d.step(45, { ...card, paused: true })).toBe(false);
  expect(d.notice?.seconds).toBeCloseTo(0.1);
  expect(d.step(1, { ...card, phase: 'checking' })).toBe(false);
  expect(d.notice).toBeNull();
  for (const phase of ['cleared', 'enlisted', 'duty', 'released'] as const) {
    expect(d.step(50, { ...leaving, phase })).toBe(false);
    expect(d.notice).toBeNull();
  }
});

test('a real countdown warns about the pursuit, the age and the consequence before expiring', () => {
  const d = createDemand();
  const state = newEncounter();
  state.phase = 'card';
  d.step(DOCUMENT_S - 2, card);
  const text = inspectionText(state, 'gate', 26, 2, 0, true, undefined, d.notice)!;
  expect(text.title).toContain('26');
  expect(text.title).toContain('Служба');
  expect(text.hint).toContain('★★');
  expect(text.detail).toBe('2 с');
  expect(d.step(2, card)).toBe(true);
  expect(d.step(2, card)).toBe(false);
});

const shooter = { id: 7, distanceM: 19, exposure: 1, down: false };
const fire: FireFrame = {
  dt: 0.1,
  stars: 2,
  compliant: false,
  speedMps: 3,
  driving: true,
  officers: [shooter],
  random: () => 0,
};
function events(kind: 'patrol' | 'inspection', changes: Partial<FireFrame> = {}) {
  const control = createFireControl(kind);
  return Array.from({ length: 45 }, () => control.step({ ...fire, ...changes }).events).flat();
}

test('the checkpoint detail warns then fires, a regular two-star patrol retains its normal weapons', () => {
  expect(events('patrol')).toEqual([]);
  const shots = events('inspection');
  expect(shots[0]).toEqual({ kind: 'warn', id: 7 });
  expect(shots[1]).toMatchObject({ kind: 'attack', weapon: 'pistol', hit: true });
  const walk = events('inspection', { driving: false });
  expect(walk[1]).toMatchObject({ kind: 'attack', weapon: 'pistol' });
  expect(events('inspection', { stars: 1 })).toEqual([]);
  expect(events('inspection', { compliant: true }).some(e => e.kind === 'attack')).toBe(false);
});

test('the detail observes cover, range, incapacitation and the final chance to surrender', () => {
  for (const changes of [{ exposure: 0 }, { down: true }, { distanceM: 77 }])
    expect(events('inspection', { officers: [{ ...shooter, ...changes }] })).toEqual([]);
  const control = createFireControl('inspection');
  control.step(fire);
  for (let i = 0; i < 8; i++) expect(control.step(fire).events).toEqual([]);
  for (let i = 0; i < 40; i++)
    expect(control.step({ ...fire, compliant: true }).events).toEqual([]);
  control.reset();
  expect(control.step(fire).events[0]?.kind).toBe('warn');
});
