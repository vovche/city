import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createMinimapImage, MINIMAP_HIDING_CLASSES } from '../../src/drive/minimap-image';

const globals = globalThis as Record<string, unknown>;
const saved = { document: globals.document, Image: globals.Image };
let classes: Set<string>;
let images: FakeImage[];

class FakeImage {
  decoding = '';
  src = '';
  complete = false;
  naturalWidth = 0;
  private listener = (): void => {};
  constructor() {
    images.push(this);
  }
  addEventListener(_: string, listener: () => void): void {
    this.listener = listener;
  }
  arrive(): void {
    this.complete = true;
    this.naturalWidth = 8192;
    this.listener();
  }
}

beforeEach(() => {
  classes = new Set();
  images = [];
  globals.document = { body: { classList: { contains: (name: string) => classes.has(name) } } };
  globals.Image = FakeImage;
});
afterEach(() => {
  for (const [name, value] of Object.entries(saved))
    if (value === undefined) delete globals[name];
    else globals[name] = value;
});

describe('minimap picture', () => {
  test('a phone never downloads it', () => {
    classes.add('bell--touch').add('bell--minimal');
    const minimap = createMinimapImage('/map.jpg', () => {});
    for (let i = 0; i < 5; i++) expect(minimap.visible(true)).toBe(false);
    expect(minimap.picture()).toBeNull();
    expect(images).toHaveLength(0);
  });

  test('outside the car it is neither visible nor downloaded', () => {
    const minimap = createMinimapImage('/map.jpg', () => {});
    expect(minimap.visible(false)).toBe(false);
    expect(images).toHaveLength(0);
  });

  test('a computer starts the download at once and draws again when it arrives', () => {
    let redraws = 0;
    const minimap = createMinimapImage('/map.jpg', () => redraws++);
    expect(minimap.visible(true)).toBe(true);
    expect(images.map(image => image.src)).toEqual(['/map.jpg']);
    expect(redraws).toBe(1);
    expect(minimap.picture()).toBeNull();
    images[0]!.arrive();
    expect(redraws).toBe(2);
    expect(minimap.picture()).toBe(images[0] as unknown as HTMLImageElement);
    minimap.visible(true);
    expect(redraws).toBe(2);
  });

  for (const name of MINIMAP_HIDING_CLASSES)
    test(`${name}: appearing while driving loads once and asks for a redraw`, () => {
      classes.add(name);
      let redraws = 0;
      const minimap = createMinimapImage('/map.jpg', () => redraws++);
      expect(minimap.visible(true)).toBe(false);
      expect(redraws).toBe(0);
      classes.delete(name);
      expect(minimap.visible(true)).toBe(true);
      expect(redraws).toBe(1);
      classes.add(name);
      expect(minimap.visible(true)).toBe(false);
      classes.delete(name);
      expect(minimap.visible(true)).toBe(true);
      expect(redraws).toBe(2);
      expect(images).toHaveLength(1);
    });

  test('the class list is the one of the style sheets', () => {
    const css = (name: string) =>
      readFileSync(new URL(`../../src/ui/${name}`, import.meta.url), 'utf8');
    const hiding = new Set<string>();
    for (const [, selectors, body] of css('hud-parts.css').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/display:\s*none/.test(body!)) continue;
      for (const selector of selectors!.split(',')) {
        const match = /^body\.([\w-]+) \.bell-drive-map$/.exec(selector.trim());
        if (match) hiding.add(match[1]!);
      }
    }
    expect(css('hud-regions.css')).toContain(
      'body.bell--hud-hidden .bell-hud__region > :not(.bell-hud-panel)',
    );
    hiding.add('bell--hud-hidden');
    expect([...hiding].sort()).toEqual([...MINIMAP_HIDING_CLASSES].sort());
  });
});
