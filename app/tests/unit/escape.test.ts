import { afterEach, beforeEach, expect, test } from 'bun:test';
import { installEscape, modalOpen, pushEscapeLayer } from '../../src/ui/escape';

const scope = globalThis as unknown as Record<string, unknown>;
const NAMES = ['addEventListener', 'removeEventListener', 'HTMLElement'] as const;
const saved = NAMES.map(name => [name, scope[name]] as const);
let win: EventTarget;

beforeEach(() => {
  win = new EventTarget();
  scope.addEventListener = win.addEventListener.bind(win);
  scope.removeEventListener = win.removeEventListener.bind(win);
  scope.HTMLElement = class {};
});
afterEach(() => {
  for (const [name, value] of saved) scope[name] = value;
});

/** Presses Escape; true when somebody after this handler would still see it. */
function press(): boolean {
  let passed = false;
  const later = (): void => void (passed = true);
  win.addEventListener('keydown', later, { capture: true, once: true });
  win.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code: 'Escape' }));
  win.removeEventListener('keydown', later, true);
  return passed;
}

test('Escape closes the topmost panel first, then serves the editor, then opens the menu', () => {
  const log: string[] = [];
  let editorNeedsIt = true;
  const uninstall = installEscape({
    neededElsewhere: () => editorNeedsIt,
    openDashboard: () => log.push('menu'),
  });
  const panel = (name: string, modal = false): void => {
    const release = pushEscapeLayer(() => {
      log.push(name);
      release();
    }, modal);
  };
  panel('radio');
  panel('map', true);
  expect(modalOpen()).toBe(true);
  expect(press()).toBe(false);
  expect(modalOpen()).toBe(false);
  expect(press()).toBe(false);
  expect(press()).toBe(true);
  editorNeedsIt = false;
  expect(press()).toBe(false);
  expect(log).toEqual(['map', 'radio', 'menu']);
  uninstall();
});
