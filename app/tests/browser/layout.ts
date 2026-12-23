// Finds HUD elements that cover each other or leave the screen, by their real rectangles.
import type { Page } from 'playwright-core';

const HUD_ELEMENTS = [
  '.bell-hud__region > *',
  // The floating panels of the map editor.
  '.bell-edit',
  '.bell-props',
  '.bell-build-bar',
  '.bell-build-sub',
  '.bell-minimap',
  '.bell-hint',
].join(',');

export interface HudLayout {
  visible: string[];
  problems: string[];
}

export function readHudLayout(page: Page): Promise<HudLayout> {
  return page.evaluate(selector => {
    const boxes = [...document.querySelectorAll<HTMLElement>(selector)].flatMap(el => {
      const box = el.getBoundingClientRect();
      const shown = box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== 'hidden';
      return shown ? [{ el, box, name: el.id || el.className.toString() }] : [];
    });
    const problems: string[] = [];
    const slack = 1;
    for (const { name, box } of boxes)
      if (
        box.left < -slack ||
        box.top < -slack ||
        box.right > innerWidth + slack ||
        box.bottom > innerHeight + slack
      )
        problems.push(`${name} leaves the screen`);
    boxes.forEach((a, i) => {
      for (const b of boxes.slice(i + 1)) {
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        if (
          a.box.left < b.box.right - slack &&
          b.box.left < a.box.right - slack &&
          a.box.top < b.box.bottom - slack &&
          b.box.top < a.box.bottom - slack
        )
          problems.push(`${a.name} covers ${b.name}`);
      }
    });
    return { visible: boxes.map(b => b.name), problems };
  }, HUD_ELEMENTS);
}
