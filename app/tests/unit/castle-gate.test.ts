import { afterEach, expect, test } from 'bun:test';
import { createCastleGate } from '../../src/app/castle-gate';
import type { Session } from '../../src/app/session';
import { TOWN } from '../../src/app/town';
import { boxFromPose, createCityCollision } from '../../src/drive/city-collision';
import { localDay, TICKET_KEY } from '../../src/game/castle-ticket';
import { atGate, KIOSK, LEAF, OUT } from '../../src/site/castle-gate/plan';
import { installEscape } from '../../src/ui/escape';

class Element {
  style = {};
  hidden = false;
  disabled = false;
  focused = false;
  textContent = '';
  onclick?: () => void;
  constructor(readonly tagName: string) {}
  append() {}
  remove() {}
  setAttribute() {}
  showModal() {}
  close() {}
  focus() {
    this.focused = true;
  }
  click() {
    if (!this.disabled) this.onclick?.();
  }
}

const cleanup: (() => void)[] = [];
afterEach(() => {
  while (cleanup.length) cleanup.pop()!();
});

function game(out: number, driving = false, balance = 200) {
  const elements: Element[] = [];
  const keys = new EventTarget();
  const fake = {
    document: {
      body: new Element('body'),
      createElement(tag: string) {
        const node = new Element(tag);
        elements.push(node);
        return node;
      },
    },
    HTMLElement: Element,
    addEventListener: keys.addEventListener.bind(keys),
    removeEventListener: keys.removeEventListener.bind(keys),
  };
  for (const [key, value] of Object.entries(fake)) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    cleanup.push(() => {
      if (saved) Object.defineProperty(globalThis, key, saved);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  cleanup.push(installEscape({ neededElsewhere: () => false, openDashboard() {} }));
  const collision = createCityCollision({
    terrain: {
      x0: -900,
      z0: 300,
      n: 1,
      cell: 200,
      heights: [
        [0, 0],
        [0, 0],
      ],
    },
    buildings: [],
  });
  const pose = { ...atGate(out, 0), grounded: true, yaw: Math.atan2(OUT.x, OUT.z), speed: 0 };
  const lines: string[] = [];
  const sounds: string[] = [];
  const saves = new Map<string, string>();
  let owner = '';
  let action = '';
  const session = {
    scene: {},
    params: { mode: 'drive' },
    walk: true,
    driveActive: driving,
    collision,
    drive: { pose: () => pose, motion: () => ({ travel: Math.abs(pose.speed) }) },
    drivenCar: { kind: 'sedan' },
    walker: { get: () => pose, riding: () => false, aloft: () => false },
    onFoot: () => !session.driveActive,
    economy: {
      ticket(fare: number) {
        if (balance < fare) return false;
        balance -= fare;
        return true;
      },
      say: (text: string) => lines.push(text),
      money: () => balance,
    },
    audio: { play: ({ sound }: { sound: string }) => sounds.push(sound) },
    touchControls: { setCanEnter: (_: boolean, name: string) => (action = name) },
    keyboardOwned: () => !!owner,
    setKeyboardOwner: (name: string, owns: boolean) => (owner = owns ? name : ''),
    onDispose: (run: () => void) => cleanup.push(run),
  };
  const storage = { getItem: saves.get.bind(saves), setItem: saves.set.bind(saves) };
  const old = TOWN.id;
  TOWN.id = 'kamianets';
  cleanup.push(() => (TOWN.id = old));
  const gate = createCastleGate(session as unknown as Session, storage as unknown as Storage);
  const buttons = elements.filter(node => node.tagName === 'button');
  gate.frame(0);
  return {
    ...gate.debug!,
    gate,
    pose,
    lines,
    sounds,
    saves,
    session,
    collision,
    elements,
    buttons,
    owner: () => owner,
    action: () => action,
    press: (code: string) => keys.dispatchEvent(Object.assign(new Event('keydown'), { code })),
    go: (out: number, south = 0) => Object.assign(pose, atGate(out, south)),
    solid(south: number) {
      const { x, z } = atGate(-LEAF.inset, south);
      return collision.collideCircle(x, z, 0.38).hit;
    },
  };
}

test('no ticket keeps all three solids, even when pressed against the gate', () => {
  const g = game(5);
  g.go(-0.5);
  g.gate.frame(10);
  expect(g.state()).toEqual({ leaves: 0, wicket: 0 });
  for (const south of [-1.25, -0.54, 0.8]) expect(g.solid(south)).toBeTrue();
  g.go(61);
  g.gate.frame(0);
  expect(g.solid(0.8)).toBeFalse();
});

test('the prompt and digit buy a day ticket, only the wicket clears', () => {
  const g = game(2);
  const hint = new Element('div');
  expect(g.gate.prompt(hint as unknown as HTMLElement)).toBeTrue();
  expect(g.action()).toBe('tickets');
  expect(g.gate.toggle()).toBeTrue();
  expect(g.owner()).toBe('castle');
  expect(g.buttons[2]!.focused).toBeTrue();
  g.press('Digit1');
  expect(g.owner()).toBe('');
  expect(g.ticket()).toBe('person');
  expect(JSON.parse(g.saves.get(TICKET_KEY)!)).toEqual({
    day: localDay(new Date()),
    kind: 'person',
  });
  g.gate.frame(0.35);
  expect(g.solid(-0.54)).toBeTrue();
  g.gate.frame(0.35);
  expect(g.solid(-0.54)).toBeFalse();
  expect(g.solid(0.8)).toBeTrue();
  expect(g.solid(-1.25)).toBeTrue();
  expect(g.sounds).toEqual(['service-latch']);
  expect(g.buttons[0]!.hidden).toBeTrue();
  const alongWall = (m: number) =>
    Object.assign(g.pose, {
      x: KIOSK.x + KIOSK.dx * m,
      z: KIOSK.z + KIOSK.dz * m,
    });
  alongWall(KIOSK.half + 2.61);
  expect(g.gate.toggle()).toBeFalse();
  alongWall(KIOSK.half + 2.59);
  expect(g.gate.toggle()).toBeTrue();
  expect(g.buttons[2]!.disabled).toBeTrue();
  g.press('Digit2');
  expect(g.ticket()).toBe('vehicle');
  expect(g.session.economy.money()).toBe(0);
});

test('coming back to a shut gate with a car at its foot does not open it', () => {
  const g = game(61);
  const { x, z } = atGate(1.4, 0);
  g.collision.addRuntime(42, boxFromPose(x, z, g.pose.yaw, 2.3, 0.9));
  g.go(5);
  g.gate.frame(3);
  expect(g.state()).toEqual({ leaves: 0, wicket: 0 });
  expect(game(-0.5).state().leaves).toBe(0);
});

test('a driven bus still holds the gate with its nose when the free camera takes over', () => {
  const g = game(-11, true);
  Object.assign(g.session.drivenCar, { model: 'route-bus-intercity' });
  g.gate.frame(3);
  g.go(6);
  g.session.walk = false;
  g.gate.frame(6);
  expect(g.state().leaves).toBe(1);
  g.go(8);
  g.gate.frame(3);
  expect(g.state().leaves).toBe(0);
});

test('a stopped driver can buy by O, the leaves still block while swinging', () => {
  const g = game(8, true);
  expect(g.gate.toggle()).toBeFalse();
  g.pose.speed = -1;
  g.press('KeyO');
  expect(g.owner()).toBe('');
  expect(g.lines.at(-1)).toContain('Зупиніться');
  g.pose.speed = 0.9;
  g.press('KeyO');
  g.press('Digit2');
  g.gate.frame(1.3);
  expect(g.solid(-0.54)).toBeTrue();
  g.gate.frame(1.3);
  expect(g.state()).toEqual({ leaves: 1, wicket: 0 });
  for (const south of [-1.25, -0.54, 0.8]) expect(g.solid(south)).toBeFalse();
  expect(g.sounds).toEqual(['castle-gate']);
  expect(g.lines.filter(line => line.includes('зачинена'))).toHaveLength(1);
});

test('leaving is free on foot and at the wheel', () => {
  for (const driving of [false, true]) {
    const g = game(driving ? -9 : -4, driving, 0);
    g.gate.frame(3);
    expect(g.state()[driving ? 'leaves' : 'wicket']).toBe(1);
    expect(g.ticket()).toBeNull();
    expect(g.buttons[0]!.hidden).toBeTrue();
  }
});

test('spawn in the passage opens immediately and the bumper of a left car holds it', () => {
  const g = game(-1.1);
  expect(g.state().leaves).toBe(1);
  g.go(25);
  const { x, z } = atGate(6, 0);
  g.collision.addRuntime(42, boxFromPose(x, z, g.pose.yaw, 5, 1.2));
  g.gate.frame(12);
  expect(g.state().leaves).toBe(1);
  expect(g.solid(-0.54)).toBeFalse();
  g.collision.removeRuntime(42);
  g.gate.frame(3);
  expect(g.state().leaves).toBe(0);
  expect(g.solid(-0.54)).toBeTrue();
});

test('insufficient funds leave the office open, G, O and Escape release the keyboard', () => {
  const g = game(3, false, 99);
  g.session.setKeyboardOwner('map', true);
  g.press('KeyO');
  expect(g.owner()).toBe('map');
  g.session.setKeyboardOwner('map', false);
  for (const code of ['KeyG', 'KeyO', 'Escape']) {
    g.press('KeyO');
    g.press('Digit1');
    expect(g.owner()).toBe('castle');
    expect(
      g.elements.some(e => e.textContent === 'Не вистачає грошей: треба 100 ₴, є 99 ₴'),
    ).toBeTrue();
    g.press(code);
    expect(g.owner()).toBe('');
  }
  expect(g.ticket()).toBeNull();
  expect(g.session.economy.money()).toBe(99);
});
