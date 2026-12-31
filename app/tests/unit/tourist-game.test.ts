import { expect, mock, test } from 'bun:test';
import type { Session } from '../../src/app/session';
import { SIGHTS } from '../../src/game/riddles';
import { setCarRenderer } from '../../src/traffic/car-renderer';
import { page, type PageElement, useScenarioPage } from './scenario-page';

useScenarioPage();
for (const name of ['orders', 'exam', 'economy', 'tourist'])
  mock.module(`../../src/ui/${name}.css`, () => ({}));
const { createOrders } = await import('../../src/app/orders');

/** One straight street, 3 km long, with a sight every 300 m, and a car in the middle of it. */
function town() {
  const pose = { x: 1500, y: 0, z: 0, yaw: 0, speed: 0 };
  const mesh = { position: pose };
  const body: { rider?: string } = {};
  const scene = {};
  setCarRenderer(scene as never, { bodyOf: () => body } as never);
  const blocks = Array.from({ length: 30 }, (_, i) => i * 100);
  const earn = mock((_: number) => undefined);
  let owner: string | null = null;
  const session = {
    scene,
    walk: true,
    driveActive: true,
    editor: null,
    drive: { pose: () => pose },
    drivenCar: { mesh, kind: 'sedan' },
    collision: { isClear: () => true, walkHeight: () => 0 },
    surfaceIndex: { heightAt: () => 0 },
    surface: {
      roads: blocks.map(x => ['residential', [[x, 0], [x + 100, 0]]]), // prettier-ignore
      streets: [['Сумська вулиця', [[0, 0], [3000, 0]]]], // prettier-ignore
    },
    worldSource: {
      json: {
        places: Object.values(SIGHTS).map(({ kind, name }, i) => ({
          id: i,
          name: name ?? `Місце ${kind}`,
          kind: kind ?? 'sight',
          x: i * 280,
          z: 0,
        })),
      },
    },
    scenarios: { taxi: true, tourist: true, courier: false },
    law: { detained: () => false },
    impacts: { kind: () => null },
    economy: { earn },
    keyboardOwned: () => owner !== null,
    setKeyboardOwner: (name: string, on: boolean) => void (owner = on ? name : null),
    onDispose: (run: () => void) => void page.leave.push(run),
  };
  const orders = createOrders(session as unknown as Session);
  const byId = (id: string) => page.made.find(element => element.id === id)!;
  const board = byId('bell-order-board');
  const sheet = byId('bell-tourist-sheet');
  const line = page.made.find(({ className }) => className === 'bell-orders__line')!;
  const button = (root: PageElement, words: string) =>
    root.find(({ tagName, textContent }) => tagName === 'BUTTON' && textContent.includes(words))!;
  const answers = () => {
    const all: PageElement[] = [];
    sheet.find(element => {
      if (element.className === 'bell-exam-sheet__answer') all.push(element);
      return false;
    });
    return all;
  };
  const game = {
    session,
    orders,
    pose,
    body,
    board,
    sheet,
    earn,
    button,
    answers,
    owner: () => owner,
    said: () => line.textContent,
    frames(n = 1) {
      for (let i = 0; i < n; i++) orders.update(0.1);
    },
    /** Puts the car at the goal and lets the time pass. */
    arrive() {
      const goal = orders.target()!;
      pose.x = goal.x;
      pose.z = goal.z;
      game.frames(100);
    },
    take() {
      page.keys.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyJ' }));
      button(board, '???').click();
    },
    /** Chooses until the window says it is right; `misses` wrong ones first. */
    reply(misses = 0) {
      let left = misses;
      while (!button(sheet, 'Далі')) {
        const open = answers().filter(node => !node.disabled);
        const right = open.find(node => game.isRight(node))!;
        const wrong = open.find(node => node !== right);
        (left-- > 0 && wrong ? wrong : right).click();
      }
      const text = sheet.textContent;
      button(sheet, 'Далі').click();
      return text;
    },
    isRight: (_: PageElement): boolean => false,
  };
  return game;
}

/** The right answer is known only to the riddle: try it on a copy of the texts. */
const { PHRASES } = await import('../../src/game/riddles');
const { inEnglish } = await import('../../src/game/tourist');
function knowing(game: ReturnType<typeof town>) {
  const phrases = new Set<string>(Object.values(PHRASES).flat().map(({ options }) => options[0]!.text)); // prettier-ignore
  game.isRight = node => {
    const text = node.textContent.replace(/^\d\. /, '');
    const heard = game.sheet.textContent;
    for (const { kind, name, clues } of Object.values(SIGHTS))
      if (clues.some(({ say }) => heard.includes(say))) return text === (name ?? `Місце ${kind}`);
    const fare = /(\d+) ₴\. Що/.exec(heard);
    if (fare) return text.toLowerCase() === `${inEnglish(Number(fare[1]))} hryvnias.`;
    return phrases.has(text);
  };
  return game;
}

test('the whole ride: the end is hidden, two riddles, the drive, the price, the pay', () => {
  const game = knowing(town());
  game.take();
  expect(game.orders.target()!.label).toMatch(/Турист|Міс/);
  expect(game.sheet.hidden).toBe(true);
  game.arrive();
  expect(game.sheet.hidden).toBe(false);
  expect(game.owner()).toBe('orders');
  expect(game.body.rider).toBeDefined();
  const start = game.orders.target()!;
  expect(game.reply()).toContain('+20 ₴');
  expect(game.orders.target()).toEqual(start);
  expect(game.reply()).toContain('+20 ₴');
  expect(game.owner()).toBeNull();
  const goal = game.orders.target()!;
  expect(goal.label).not.toBe(start.label);
  // Little by little: a jump over the map ends an order.
  while (Math.abs(goal.x - game.pose.x) > 1) {
    game.pose.x += Math.sign(goal.x - game.pose.x) * Math.min(30, Math.abs(goal.x - game.pose.x));
    game.pose.speed = 10;
    game.frames();
  }
  game.pose.z = goal.z;
  game.pose.speed = 0;
  game.frames();
  expect(game.sheet.textContent).toContain('How much is it');
  expect(game.earn).not.toHaveBeenCalled();
  const fare = Number(/(\d+) ₴\. Що/.exec(game.sheet.textContent)![1]);
  game.reply();
  expect(game.earn).toHaveBeenCalledTimes(1);
  expect(game.earn.mock.calls[0]![0]).toBe(fare + Math.round(fare * 0.4) + 60);
  expect(game.orders.target()).toBeNull();
  expect(game.body.rider).toBeUndefined();
});

test('a wrong answer is replied to in English, closes that choice and pays less', () => {
  const game = knowing(town());
  game.take();
  game.arrive();
  const said = game.sheet.textContent;
  const wrong = game.answers().find(node => !game.isRight(node))!;
  wrong.click();
  expect(wrong.disabled).toBe(true);
  expect(wrong.textContent).toStartWith('✗');
  expect(game.sheet.textContent).not.toBe(said);
  expect(game.sheet.textContent).toContain('Ні, не те');
  // The keys follow the numbers on the buttons that are left.
  const second = game.answers().filter(node => !node.disabled)[1]!;
  expect(second.textContent).toStartWith('2. ');
  expect(game.reply()).toContain('+10 ₴');
  expect(game.reply(2)).toContain('Так, це воно');
});

test('a hint halves the bonus, and the answer shown earns nothing but the ride goes on', () => {
  const game = knowing(town());
  game.take();
  game.arrive();
  game.button(game.sheet, 'Підказка').click();
  expect(game.reply()).toContain('+10 ₴');
  game.button(game.sheet, 'Покажи').click();
  expect(game.sheet.textContent).toContain('Ось що');
  game.button(game.sheet, 'Далі').click();
  expect(game.sheet.hidden).toBe(true);
  expect(game.orders.target()).not.toBeNull();
});

test('switched off in the middle of a riddle, the driver is free and nobody sits beside', () => {
  const game = town();
  game.take();
  game.arrive();
  expect(game.sheet.hidden).toBe(false);
  game.orders.cancel('taxi');
  expect(game.sheet.hidden).toBe(false);
  game.orders.cancel('tourist');
  expect(game.sheet.hidden).toBe(true);
  expect(game.owner()).toBeNull();
  expect(game.body.rider).toBeUndefined();
  expect(game.orders.target()).toBeNull();
  game.frames(10);
  expect(game.sheet.hidden).toBe(true);
  game.session.scenarios.tourist = false;
  page.keys.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyJ' }));
  expect(game.board.hidden).toBe(false);
  expect(game.button(game.board, '???')).toBeUndefined();
  expect(game.button(game.board, '₴')).toBeDefined();
});
