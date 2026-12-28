import { expect, test } from 'bun:test';
import type { Session } from '../../src/app/session';
import { createSchoolTest } from '../../src/app/school-test';
import { createVending, MACHINES } from '../../src/app/vending';
import { schoolToWorld, schoolYToWorld } from '../../src/site/school-world';
import { createTouchControls, type TouchControls } from '../../src/ui/touch-controls';

class Element extends EventTarget {
  style = { setProperty() {} };
  classList = { toggle() {}, remove() {} };
  dataset: Record<string, string> = {};
  hidden = false;
  title = '';
  textContent = '';
  icon: unknown;
  attributes = new Map<string, string>();
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  getAttribute(name: string) {
    return this.attributes.get(name);
  }
  replaceChildren(icon: unknown, caption: string) {
    this.icon = icon;
    this.textContent = caption;
  }
  append() {}
  remove() {}
}

function withPad(run: (controls: TouchControls, action: Element, hint: HTMLElement) => void) {
  const elements: Element[] = [];
  const createElement = () => {
    const node = new Element();
    elements.push(node);
    return node;
  };
  const globals = globalThis as Record<string, unknown>;
  const fake = {
    document: Object.assign(new EventTarget(), {
      body: new Element(),
      createElement,
      createElementNS: createElement,
      createTextNode: createElement,
    }),
    matchMedia: () => new EventTarget(),
  };
  const saved = new Map(Object.keys(fake).map(key => [key, globals[key]]));
  Object.assign(globals, fake);
  let pad: TouchControls | undefined;
  try {
    pad = createTouchControls({ mode: 'on', onView() {}, onJump() {}, onVehicle() {} });
    const button = elements.find(node => node.dataset.action === 'enter')!;
    run(pad, button, document.createElement('div'));
  } finally {
    pad?.setMode('off');
    pad?.dispose();
    for (const [key, value] of saved)
      if (value === undefined) delete globals[key];
      else globals[key] = value;
  }
}

test('a machine takes precedence over a kiosk and the car door still works', () => {
  withPad((touchControls, action, hint) => {
    const kiosk = { x: 0, z: 0, kind: 'kiosk_b' };
    const position = { ...kiosk, grounded: true };
    const opened: string[] = [];
    const vending = createVending({
      touchControls,
      kiosks: [kiosk],
      onDispose() {},
      onFoot: () => true,
      walker: { get: () => position, aloft: () => false, riding: () => false },
      economy: { openShop: (kind: string) => opened.push(kind) },
    } as unknown as Session);
    expect(vending.prompt(hint)).toBe(true);
    expect(hint.textContent).toBe('G — кіоск «Кава»');
    expect(action.textContent).toBe('Кіоск');
    expect(action.getAttribute('aria-label')).toBe('Відкрити кіоск');
    expect(vending.toggle()).toBe(true);
    const icon = action.icon;
    vending.prompt(hint);
    expect(action.icon).toBe(icon);
    Object.assign(position, MACHINES[0]);
    Object.assign(kiosk, { x: position.x, z: position.z });
    expect(vending.prompt(hint)).toBe(true);
    expect(hint.textContent).toBe('G — автомат із їжею');
    expect(action.textContent).toBe('Їжа');
    expect(action.title).toBe('Відкрити автомат із їжею');
    expect(vending.toggle()).toBe(true);
    expect(opened).toEqual(['kiosk_b', 'machine']);
    touchControls.setDriving(true);
    expect(action.textContent).toBe('Вийти');
    touchControls.setDriving(false);
    touchControls.setCanEnter(true);
    expect(action.textContent).toBe('Сісти');
  });
});

test('the English classroom offers a test only on its own floor', () => {
  withPad((touchControls, action, hint) => {
    const school = {};
    const current = { ...schoolToWorld(12, -27), y: schoolYToWorld(0) };
    const dispose: (() => void)[] = [];
    const quiz = createSchoolTest({
      site: school,
      school,
      current,
      touchControls,
      onDispose: (fn: () => void) => dispose.push(fn),
    } as unknown as Session);
    try {
      expect(quiz.prompt(hint)).toBe(true);
      expect(hint.textContent).toBe('G — тест з англійської (заробіток)');
      expect(action.textContent).toBe('Тест');
      expect(action.getAttribute('aria-label')).toBe('Тест з англійської');
      current.y = schoolYToWorld(3);
      touchControls.setCanEnter(false);
      expect(quiz.prompt(hint)).toBe(false);
      expect(action.hidden).toBe(true);
      expect(quiz.toggle()).toBe(false);
    } finally {
      for (const fn of dispose) fn();
    }
  });
});

test('an unavailable vending machine leaves the current interaction alone', () => {
  withPad((touchControls, action, hint) => {
    const position = { ...MACHINES[0]!, grounded: false };
    const vending = createVending({
      touchControls,
      kiosks: [],
      onDispose() {},
      onFoot: () => true,
      walker: { get: () => position, aloft: () => false, riding: () => false },
    } as unknown as Session);
    touchControls.setCanEnter(true, 'climb');
    hint.textContent = 'G — лізти';
    expect(vending.prompt(hint)).toBe(false);
    expect(action.textContent).toBe('Лізти');
    expect(hint.textContent).toBe('G — лізти');
    position.grounded = true;
    expect(vending.prompt(hint)).toBe(true);
    expect(action.textContent).toBe('Їжа');
  });
});
