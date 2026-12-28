import { expect } from 'bun:test';
import type { Page } from 'playwright-core';
import { readHudLayout } from './layout';

const PHONE = [
  { width: 414, height: 715, insets: { top: 44, right: 0, bottom: 34, left: 0 } },
  { width: 896, height: 350, insets: { top: 0, right: 44, bottom: 21, left: 44 } },
];

export async function checkTouchRadio(page: Page): Promise<void> {
  const panel = page.locator('.bell-radio__panel');
  const cdp = await page.context().newCDPSession(page);
  await page.locator('.bell-radio__toggle').tap();
  for (const { width, height, insets } of PHONE) {
    await page.setViewportSize({ width, height });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
    await page.evaluate(
      () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    expect((await readHudLayout(page)).problems).toEqual([]);
    const box = (await panel.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(insets.left);
    expect(box.y).toBeGreaterThanOrEqual(insets.top);
    expect(box.x + box.width).toBeLessThanOrEqual(width - insets.right);
    expect(box.y + box.height).toBeLessThanOrEqual(height - insets.bottom);
    const issues = await panel.evaluate(root => {
      const problems: string[] = [];
      if (root.scrollHeight > root.clientHeight) problems.push('panel scrolls');
      const list = root.querySelector('.bell-radio__stations')!.getBoundingClientRect();
      const selected = root.querySelector('[aria-selected=true]')!.getBoundingClientRect();
      if (selected.top < list.top - 1 || selected.bottom > list.bottom + 1)
        problems.push('current station clipped');
      for (const el of root.querySelectorAll('button, input')) {
        const { width, height } = el.getBoundingClientRect();
        if (Math.min(width, height) < 44) problems.push(el.className);
      }
      for (const el of [
        root,
        ...root.querySelectorAll('.bell-radio__station, .bell-radio__station-name'),
      ])
        if (el.scrollWidth > el.clientWidth) problems.push(el.className);
      return problems;
    });
    expect(issues).toEqual([]);
  }

  // The left thumb can browse the presets without starting the steering stick.
  const stations = page.locator('.bell-radio__stations');
  const before = await stations.evaluate(el => el.scrollTop);
  const box = (await stations.boundingBox())!;
  const start = { x: box.x + box.width / 2, y: box.y + box.height - 12 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  for (const distance of [25, 55, 85]) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: start.x, y: start.y - distance }],
    });
  }
  await page.waitForFunction(
    y => document.querySelector('.bell-radio__stations')!.scrollTop > y,
    before,
  );
  expect(await page.locator('.bell-stick-base').isVisible()).toBe(false);
  expect(await page.evaluate(() => window.__bell!.drive!.pose().speed)).toBeCloseTo(0);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

  const field = page.locator('#bell-radio-custom-input');
  await field.tap();
  await page.keyboard.type('r[]');
  expect(await field.inputValue()).toBe('r[]');
  await page.keyboard.press('Escape');
  expect(await panel.isVisible()).toBe(false);
  expect(await page.locator('#bell-dashboard').isVisible()).toBe(false);
}
