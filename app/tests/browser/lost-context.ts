// The last fraction of classic startup can outlive the canvas. Let readiness finish on a
// lost context to make sure it cannot uncover a blank game or cancel the recovery.
import { expect } from 'bun:test';
import type { Browser } from 'playwright-core';
import { PREVIEW_URL } from '../../tools/shots';

export async function checkLostContext(browser: Browser) {
  const page = await browser.newPage({ viewport: { width: 414, height: 715 }, hasTouch: true });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('lost-once')) return;
      sessionStorage.setItem('lost-once', 'yes');
      let lost = false;
      document.addEventListener('webglcontextlost', () => (lost = true), {
        capture: true,
        once: true,
      });
      let game: Window['__bell'];
      Object.defineProperty(window, '__bell', {
        configurable: true,
        get: () => game,
        set(value: Window['__bell']) {
          game = value;
          game?.zpScene.addIsReadyCheck({ isReady: () => lost });
        },
      });
    });
    await page.goto(PREVIEW_URL + '/drive?city=classic&webgpu=0&quality=low&radius=60&touch=1');
    await page.waitForFunction(
      () =>
        window.__bell?.city?.()?.mode === 'driving' &&
        document.querySelector('[aria-valuenow="98"]'),
      undefined,
      { timeout: 90_000 },
    );
    const before = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
      // A fresh start without a saved position must fail this check.
      const drive = window.__bell!.drive!;
      const { x, z, yaw } = drive.pose();
      drive.place(x - 3 * Math.sin(yaw), z - 3 * Math.cos(yaw), yaw);
      const position = drive.pose();
      const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl')!;
      gl.getExtension('WEBGL_lose_context')!.loseContext();
      return position;
    });
    const recovery = page.getByRole('progressbar', { name: 'Відновлюємо гру…' });
    await recovery.waitFor({ timeout: 2500 });
    expect(await recovery.getAttribute('aria-valuenow')).toBeNull();
    expect(await page.locator('#bell-loading').innerText()).not.toContain('%');
    await page.waitForFunction(
      () =>
        performance
          .getEntriesByType('navigation')
          .some(t => (t as PerformanceNavigationTiming).type === 'reload') &&
        window.__bell?.city?.()?.mode === 'driving' &&
        !document.querySelector('#bell-loading'),
      undefined,
      { timeout: 90_000 },
    );
    const after = await page.evaluate(async () => {
      await window.__bell!.ready;
      const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
      const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl')!;
      return { ...window.__bell!.drive!.pose(), lost: gl.isContextLost() };
    });
    expect(after.lost).toBe(false);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(1);
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
}
