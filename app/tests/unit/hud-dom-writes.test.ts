// The HUD is fed every frame; the page must be written only when something visible changes.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createSpeedometer } from '../../src/ui/speedometer';

let writes: string[] = [];

/** Just enough of an element to count the writes. */
class FakeElement {
  private readonly values = new Map<string, unknown>();
  constructor(readonly tag: string) {
    for (const name of ['hidden', 'textContent', 'className'])
      Object.defineProperty(this, name, {
        get: () => this.values.get(name),
        set: value => {
          writes.push(`${tag}.${name}=${String(value)}`);
          this.values.set(name, value);
        },
      });
  }
  setAttribute(name: string, value: string): void {
    writes.push(`${this.tag}@${name}=${value}`);
    this.values.set(name, value);
  }
  append(): void {}
}

const holder = globalThis as { document?: unknown };
const before = holder.document;
beforeAll(() => {
  holder.document = {
    createElement: (tag: string) => new FakeElement(tag),
    createElementNS: (_ns: string, tag: string) => new FakeElement(tag),
  };
});
afterAll(() => {
  if (before === undefined) delete holder.document;
  else holder.document = before;
});

test('the speedometer writes only what changed', () => {
  const speed = createSpeedometer();
  const during = (act: () => void): string[] => {
    writes = [];
    act();
    return writes;
  };
  expect(during(() => speed.setSpeed(50))).toEqual([
    'div.hidden=false',
    'text.textContent=50',
    'div@aria-label=Швидкість 50 кілометрів за годину',
    'path@stroke-dashoffset=75.0',
  ]);
  expect(during(() => speed.setSpeed(50))).toEqual([]);
  // The arc is finer than the number.
  expect(during(() => speed.setSpeed(50.4))).toEqual(['path@stroke-dashoffset=74.8']);
  expect(during(() => speed.setSpeed(null))).toEqual(['div.hidden=true']);
  expect(during(() => speed.setSpeed(null))).toEqual([]);
  expect(during(() => speed.setSpeed(50.4))).toEqual(['div.hidden=false']);
  expect(during(() => speed.setVisible(false))).toEqual(['div.hidden=true']);
  expect(during(() => speed.setSpeed(90))).toEqual([]);
  expect(during(() => speed.setVisible(true))).toContain('text.textContent=90');
  // Boosted flight: the number goes past the arc, which stays full.
  expect(during(() => speed.setSpeed(400))).toContain('text.textContent=400');
  expect(during(() => speed.setSpeed(400))).toEqual([]);
});
