import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { BUTTON } from '../../src/game/state';
import { createPlayerInput, MOUSE_RAD_PER_PX } from '../../src/input/player-input';

const GLOBALS = ['addEventListener', 'removeEventListener', 'document', 'HTMLElement'] as const;

/** Window, document and canvas with just enough behaviour for keyboard and mouse input. */
function installDom() {
  const scope = globalThis as unknown as Record<string, unknown>;
  const saved = GLOBALS.map(name => [name, Object.getOwnPropertyDescriptor(scope, name)] as const);
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), {
    hidden: false,
    pointerLockElement: null as unknown,
    exits: 0,
    requests: 0,
    exitPointerLock() {
      doc.exits++;
      doc.pointerLockElement = null;
    },
  });
  const canvas = Object.assign(new EventTarget(), {
    tabIndex: 0,
    focus() {},
    requestPointerLock() {
      doc.requests++;
      doc.pointerLockElement = canvas;
    },
  });
  scope.addEventListener = win.addEventListener.bind(win);
  scope.removeEventListener = win.removeEventListener.bind(win);
  scope.document = doc;
  scope.HTMLElement = class {};
  const fire = (target: EventTarget, type: string, init: object = {}): void => {
    target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), init));
  };
  return {
    doc,
    canvas: canvas as unknown as HTMLCanvasElement,
    lock: () => (doc.pointerLockElement = canvas),
    key: (type: 'keydown' | 'keyup', code: string) => fire(win, type, { code, repeat: false }),
    mouseDown: () => fire(win, 'mousedown', { button: 0 }),
    move: (dx: number) => fire(win, 'mousemove', { movementX: dx, movementY: 0 }),
    wheel: () => fire(canvas, 'wheel', { deltaY: 100 }),
    blur: () => fire(win, 'blur'),
    hide: () => {
      doc.hidden = true;
      fire(doc, 'visibilitychange');
    },
    restore: () => {
      for (const [name, descriptor] of saved) {
        if (descriptor) Object.defineProperty(scope, name, descriptor);
        else delete scope[name];
      }
    },
  };
}

describe('input during an impact', () => {
  let dom: ReturnType<typeof installDom>;
  beforeEach(() => {
    dom = installDom();
  });
  afterEach(() => dom.restore());
  const create = () => createPlayerInput(dom.canvas, () => undefined);
  const locked = () => dom.doc.pointerLockElement === (dom.canvas as unknown);

  test('keeps the pointer lock and looks again after recovery without a click', () => {
    const input = create();
    dom.lock();
    input.setBlocked(false, true);
    expect(locked()).toBe(true);
    dom.move(100);
    expect(input.getLook().yaw).toBe(0);
    input.setBlocked(false, false);
    dom.move(100);
    expect(input.getLook().yaw).toBeCloseTo(-100 * MOUSE_RAD_PER_PX);
    expect(dom.doc.requests).toBe(0);
    input.dispose();
  });

  test('Space is the handbrake in a car and no jump until it is pressed again on foot', () => {
    let driving = true;
    const input = createPlayerInput(dom.canvas, () => undefined, { getVehicle: () => driving });
    dom.key('keydown', 'Space');
    expect(input.sampleInput(1).buttons).toBe(BUTTON.HANDBRAKE);
    driving = false;
    expect(input.sampleInput(2).buttons).toBe(0);
    expect(input.sampleInput(3).buttons).toBe(0);
    dom.key('keyup', 'Space');
    input.sampleInput(4);
    dom.key('keydown', 'Space');
    expect(input.sampleInput(5).buttons).toBe(BUTTON.JUMP);
    input.dispose();
  });

  test('clears held states and ignores every action while stunned', () => {
    const input = create();
    dom.lock();
    dom.key('keydown', 'KeyW');
    dom.mouseDown();
    input.setSprinting(true);
    input.pressJump();
    input.setBlocked(false, true);

    dom.key('keydown', 'KeyD');
    dom.mouseDown();
    dom.wheel();
    input.setSprinting(true);
    input.pressJump();
    const stunned = input.sampleInput(1);
    expect(stunned).toMatchObject({ forward: 0, strafe: 0, buttons: 0 });

    input.setBlocked(false, false);
    const after = input.sampleInput(2);
    expect(after).toMatchObject({
      forward: 0,
      strafe: 0,
      buttons: 0,
    });
    dom.mouseDown();
    dom.key('keydown', 'Space');
    expect(input.sampleInput(3)).toMatchObject({ buttons: BUTTON.JUMP });
    input.dispose();
  });

  test('a panel opening on top of an impact releases the lock and never takes it back', () => {
    const input = create();
    dom.lock();
    input.setBlocked(false, true);
    input.setBlocked(true, true);
    expect(locked()).toBe(false);
    input.setBlocked(false, true);
    input.setBlocked(false, false);
    expect(locked()).toBe(false);
    expect(dom.doc.requests).toBe(0);
    input.dispose();
  });

  test('an impact behind an open panel stays released, and the panel may close first or last', () => {
    const input = create();
    dom.lock();
    input.setBlocked(true);
    expect(locked()).toBe(false);
    input.setBlocked(true, true);
    input.setBlocked(true, false);
    dom.key('keydown', 'KeyW');
    expect(input.sampleInput(1).forward).toBe(0);
    input.setBlocked(false);
    expect(locked()).toBe(false);
    input.dispose();
  });

  test('does not grab a lock that was not there', () => {
    const input = create();
    input.setBlocked(false, true);
    input.setBlocked(false, false);
    expect(locked()).toBe(false);
    expect(dom.doc.requests).toBe(0);
    input.dispose();
  });

  test('focus loss, hiding and disposal still release the lock while stunned', () => {
    for (const release of ['blur', 'hide', 'dispose'] as const) {
      const input = create();
      dom.lock();
      input.setBlocked(false, true);
      if (release === 'dispose') input.dispose();
      else dom[release]();
      expect(locked()).toBe(false);
      input.dispose();
    }
  });
});
