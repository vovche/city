import { expect } from 'bun:test';
import type { Page } from 'playwright-core';

type Contact = { x: number; y: number; id: number };

export async function checkPedals(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const event = (
    type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
    ...touchPoints: Contact[]
  ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const pedal = (action: string) => page.locator(`.bell-touch-button[data-action="${action}"]`);
  const centre = async (action: string, id = 2) => {
    const box = await pedal(action).boundingBox();
    if (!box) throw new Error('Missing touch button ' + action);
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2, id };
    expect(
      await page.evaluate(
        ({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.dataset.action,
        point,
      ),
    ).toBe(action);
    return point;
  };
  const pressed = (action: string) => pedal(action).getAttribute('aria-pressed');
  await page.waitForFunction(() => window.__bell!.city?.().mode === 'driving');
  await pedal('gas').waitFor();
  const gas = await centre('gas');
  const brake = await centre('brake');
  const door = await centre('exit');
  expect(door.y).toBeLessThan(brake.y);
  for (const action of ['close', 'drift', 'nitro']) await centre(action);
  const stick = { x: 94, y: page.viewportSize()!.height - 34, id: 1 };
  const speed = () => page.evaluate(() => window.__bell!.drive!.pose().speed);
  await event('touchStart', stick);
  await event('touchMove', { ...stick, x: stick.x + 2, y: stick.y - 2 });
  await page.waitForTimeout(260);
  expect(Math.abs(await speed())).toBeLessThan(0.1);
  await event('touchStart', stick, gas);
  await page.waitForFunction(() => window.__bell!.drive!.pose().speed > 2.5);
  expect(await pressed('gas')).toBe('true');
  await event('touchMove', stick, brake);
  await page.waitForFunction(
    () => document.querySelector('[data-action="brake"]')?.getAttribute('aria-pressed') === 'true',
  );
  expect(await pressed('brake')).toBe('true');
  expect(await pressed('gas')).toBe('false');
  await page.waitForFunction(() => Math.abs(window.__bell!.drive!.pose().speed) < 0.1);
  await page.waitForTimeout(360);
  expect(Math.abs(await speed())).toBeLessThan(0.1);
  await event('touchEnd');
  await event('touchStart', brake);
  await page.waitForFunction(() => window.__bell!.drive!.pose().speed < -0.5);
  await event('touchCancel');
  expect(await pressed('brake')).toBe('false');
  await event('touchStart', gas);
  expect(await pressed('gas')).toBe('true');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(
    () => document.querySelector('[data-action="gas"]')?.getAttribute('aria-pressed') === 'false',
  );
  await event('touchCancel');
  for (const name of ['gas', 'brake', 'exit', 'close', 'drift', 'nitro']) await centre(name);
}

export async function checkWalkAndRun(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await page.locator('.bell-touch-button[data-action=exit]').tap();
  await page.waitForFunction(() => window.__bell!.city?.().mode === 'onfoot');
  await page.locator('.bell-touch-button[data-action=run]').waitFor();
  expect(await page.locator('.bell-touch-button[data-action=gas]').isVisible()).toBe(false);
  const x = 150,
    y = page.viewportSize()!.height - 60;
  const badge = page.locator('.bell-stick-run');
  const move = (distance: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: y - distance }],
    });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await move(52);
  await page.locator('.bell-stick-base').waitFor();
  expect(await badge.isVisible()).toBe(false);
  await move(103);
  await badge.waitFor();
  expect(await badge.evaluate(e => getComputedStyle(e).backgroundColor)).not.toBe(
    'rgba(0, 0, 0, 0)',
  );
  await move(60);
  await badge.waitFor({ state: 'hidden' });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
