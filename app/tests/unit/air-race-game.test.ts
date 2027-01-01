import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { afterAll, expect, mock, test } from 'bun:test';
import type { Session } from '../../src/app/session';
import { byLan } from '../../src/drive/strimka-lan';
import { GATES, START } from '../../src/game/air-race';
import { page, useScenarioPage } from './scenario-page';

useScenarioPage();
for (const css of ['exam', 'race']) mock.module(`../../src/ui/${css}.css`, () => ({}));
const { createAirRace } = await import('../../src/app/air-race');

const engines: NullEngine[] = [];
// After the page is gone: an engine with a page wants all of it.
afterAll(() => engines.forEach(engine => engine.dispose()));

const DT = 1 / 30;
type At = { x: number; y: number; z: number };
const GROUND = { x: START.x, y: 44, z: START.z };
const END = { ...byLan(274, 230), y: 5 };

function town(saved: string | null = null) {
  const engine = new NullEngine();
  engines.push(engine);
  let text = saved;
  const storage = {
    getItem: () => text,
    setItem: (_: string, next: string) => void (text = next),
  } as unknown as Storage;
  let flight: (At & { speed: number }) | null = null;
  let clock = 0;
  let owner: string | null = null;
  const session = {
    scene: new Scene(engine),
    walk: true,
    editor: null,
    stage: null,
    scenarios: { airRace: true },
    walker: { riding: () => flight !== null, groundAt: () => 44 },
    glider: {
      flight: () => flight,
      clock: () => clock,
      board() {
        flight = { ...GROUND, speed: 0 };
        clock = 0;
        return true;
      },
    },
    audio: { play: () => undefined },
    impacts: { kind: () => null },
    onFoot: () => true,
    keyboardOwned: () => owner !== null,
    setKeyboardOwner: (name: string, on: boolean) => void (owner = on ? name : null),
    onDispose: (run: () => void) => void page.leave.push(run),
  };
  // The sheet of results asks the page whether there are fingers.
  const body = document.body as unknown as { classList: { contains(): boolean } };
  body.classList = { contains: () => false };
  const race = createAirRace(session as unknown as Session, storage);
  const sheet = page.made.findLast(element => element.id === 'bell-race-sheet')!;
  const click = (words: string) =>
    sheet
      .find(({ tagName, textContent }) => tagName === 'BUTTON' && textContent.includes(words))!
      .click();
  return {
    session,
    race,
    sheet,
    click,
    owner: () => owner,
    saved: () => text,
    flight: () => flight,
    lay: () => void (flight = null),
    wait(seconds: number) {
      for (let t = 0; t < seconds; t += DT) {
        clock += DT;
        race.update(DT);
      }
    },
    start() {
      race.update(DT);
      page.keys.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyF' }));
      click('На старт');
    },
    fly(points: readonly At[]) {
      for (const to of points) {
        const from = flight!;
        const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 12 / DT);
        for (let i = 1; i <= steps; i++) {
          const mix = (a: number, b: number) => a + ((b - a) * i) / steps;
          flight = {
            x: mix(from.x, to.x),
            y: mix(from.y, to.y),
            z: mix(from.z, to.z),
            speed: 12,
          };
          clock += DT;
          race.update(DT);
        }
      }
    },
    land(how: { crash?: boolean; wet?: boolean } = {}) {
      flight = null;
      race.landed({ crash: false, wet: false, ...how });
      for (let t = 0; t < 1.5; t += DT) race.update(DT);
    },
  };
}

test('from the cliff to the finish: the clock, the place, the record, and another try', () => {
  const game = town();
  game.start();
  expect(game.owner()).toBeNull();
  game.wait(5);
  // Standing costs nothing: the clock waits for the first step.
  game.fly([...GATES, END]);
  game.land();
  expect(game.sheet.hidden).toBe(false);
  expect(game.sheet.textContent).toContain('Новий рекорд');
  const { best } = JSON.parse(game.saved()!);
  expect(best).toBeGreaterThan(35);
  expect(best).toBeLessThan(50);
  game.click('Ще раз');
  expect(game.sheet.hidden).toBe(true);
  expect(game.race.active()).toBe(true);
  expect(game.flight()).toMatchObject({ x: START.x, speed: 0 });
});

test('round the bridge the finish does not count and keeps the old record', () => {
  const game = town('{"best":44}');
  game.start();
  game.fly([{ ...byLan(206, -60), y: 60 }, { ...byLan(206, 60), y: 60 }, END]);
  game.land();
  expect(game.sheet.textContent).toContain('Не зараховано');
  expect(game.saved()).toBe('{"best":44}');
});

test('a crash, the river and an early landing explain themselves and can be flown again', () => {
  for (const [how, words] of [
    [{ crash: true }, 'парашут'],
    [{ wet: true }, 'мокрий'],
    [{}, 'до фінішу лишалось'],
  ] as const) {
    const game = town();
    game.start();
    game.fly([GATES[0]!]);
    game.land(how);
    expect(game.sheet.textContent).toContain(words);
    game.click('Ще раз');
    expect(game.race.active()).toBe(true);
    expect(game.saved()).toBeNull();
  }
});

test('the switch and a glider laid down end the race and leave the player free', () => {
  for (const end of ['switch', 'laid']) {
    const game = town();
    game.start();
    if (end === 'switch') game.race.cancel();
    else game.lay();
    game.wait(0.1);
    expect(game.race.active()).toBe(false);
    expect(game.race.target()).toBeNull();
    expect(game.owner()).toBeNull();
  }
});
