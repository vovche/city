import { expect, test } from 'bun:test';
import type { Session } from '../../src/app/session';
import {
  applyScenarios,
  DEFAULT_SCENARIOS,
  runningScenarios,
  SCENARIOS,
  scenariosOf,
  type Scenario,
  type ScenarioChoices,
} from '../../src/scenarios/scenarios';
import { createStoredSettings } from '../../src/ui/dashboard/settings-port';
import { loadPreferences, PREFERENCES_KEY } from '../../src/ui/preferences';

const LIST: readonly Scenario[] = SCENARIOS;

function storageWith(text: string): Storage {
  let value = text;
  return {
    getItem: () => value,
    setItem: (_: string, next: string) => void (value = next),
  } as unknown as Storage;
}

test('every scenario has its own id, a title, a short description and a known need', () => {
  const ids = LIST.map(item => item.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const { id, title, description, needs } of LIST) {
    expect(title.length).toBeGreaterThan(0);
    expect(description.length).toBeGreaterThan(0);
    expect(description.length).toBeLessThanOrEqual(110);
    if (needs) expect(ids.filter(other => other !== id)).toContain(needs);
  }
});

test('a new player gets the game as it was before the list', () => {
  expect(DEFAULT_SCENARIOS).toEqual({
    police: true,
    tck: false,
    fairChase: true,
    communityWork: true,
    taxi: true,
    tourist: true,
    courier: true,
    drivingSchool: true,
    stadiumKicks: true,
    arena: true,
    airRace: true,
    hunger: true,
    stunts: false,
  });
});

test('choices saved before the list survive, and a switch keeps the other choices', () => {
  const storage = storageWith('{"police":false,"stunts":true,"hunger":false,"camera":"orbit"}');
  const saved = { police: false, stunts: true, hunger: false, taxi: true, courier: true };
  expect(loadPreferences(storage)).toMatchObject(saved);
  const { scenarios } = createStoredSettings(storage);
  scenarios.taxi.set(false);
  expect(scenarios.taxi.get()).toBe(false);
  expect(loadPreferences(storage)).toMatchObject({ ...saved, taxi: false, camera: 'orbit' });
  expect(JSON.parse(storage.getItem(PREFERENCES_KEY)!).police).toBe(false);
});

test('a scenario waits for the one it needs and keeps its own choice', () => {
  const chosen: ScenarioChoices = { ...DEFAULT_SCENARIOS, police: false, tck: true };
  expect(runningScenarios(chosen).tck).toBe(false);
  expect(chosen.tck).toBe(true);
  expect(runningScenarios({ ...chosen, police: true }).tck).toBe(true);
});

test('switching off ends only what was running, once', () => {
  const ended: string[] = [];
  const s = {
    scenarios: { ...DEFAULT_SCENARIOS, tck: true },
    cancelInspection: () => ended.push('tck'),
    orders: { cancel: (kind: string) => ended.push(kind) },
  } as unknown as Session;
  applyScenarios(s, { ...s.scenarios, taxi: false });
  expect(ended).toEqual(['taxi', 'tourist']);
  applyScenarios(s, { ...s.scenarios });
  expect(ended).toEqual(['taxi', 'tourist']);
  applyScenarios(s, { ...s.scenarios, police: false });
  expect(ended).toEqual(['taxi', 'tourist', 'tck']);
  applyScenarios(s, { ...s.scenarios, police: true, taxi: true });
  expect(ended).toEqual(['taxi', 'tourist', 'tck']);
});

test('a scenario of one town is in the menu of that town only', () => {
  const ids = (town: string) => scenariosOf(town).map(item => item.id);
  expect(ids('kamianets')).toContain('airRace');
  expect(ids('okhtyrka')).not.toContain('airRace');
  expect(ids('okhtyrka')).toContain('arena');
  expect(ids('kamianets')).not.toContain('arena');
  expect(ids('okhtyrka')).toContain('stadiumKicks');
});
