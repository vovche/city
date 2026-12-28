import { expect } from 'bun:test';
import type { Browser, Page } from 'playwright-core';
import { SLOW_LOAD_MS } from '../../src/ui/load-progress';
import { PREVIEW_URL } from '../../tools/shots';

async function withBlockedBundle(
  browser: Browser,
  path: string,
  bundle: RegExp,
  check: (page: Page, failDownload: () => void) => Promise<void>,
  parallel?: RegExp,
) {
  const page = await browser.newPage({ viewport: { width: 414, height: 715 }, hasTouch: true });
  let release!: () => void;
  const gate = new Promise<void>(resolve => (release = resolve));
  try {
    await page.clock.install();
    await page.route(
      bundle,
      async route => {
        await gate;
        await route.fulfill({ status: 503, body: '' });
      },
      { times: 1 },
    );
    await Promise.all([
      page.waitForRequest(bundle),
      parallel && page.waitForResponse(parallel),
      page.goto(PREVIEW_URL + path, { waitUntil: 'commit' }),
    ]);
    await page.waitForFunction(
      () => document.querySelector<HTMLImageElement>('.city-art')?.naturalWidth,
    );
    await check(page, release);
  } finally {
    release();
    await page.close();
  }
}

/** Hold the game module while the small loading screen becomes usable. Then fail it once. */
export async function checkLoadingScreen(
  browser: Browser,
  shot: (page: Page, name: string) => Promise<Buffer>,
) {
  await withBlockedBundle(
    browser,
    '/fly?webgpu=0&quality=low&radius=60',
    /\/assets\/app-[^/]+\.js$/,
    async (page, failDownload) => {
      await page.getByRole('progressbar').waitFor();
      await shot(page, 'loading-bundle');
      expect(await page.evaluate(() => window.__bell === undefined)).toBe(true);
      const restart = page.locator('#bell-load-restart');
      expect(await restart.count()).toBe(0);
      await page.clock.fastForward(SLOW_LOAD_MS);
      await restart.waitFor();
      await shot(page, 'loading-wait');
      expect(await page.locator('#bell-load-back').isVisible()).toBe(true);
      expect(await page.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
      failDownload();
      const alert = await page.locator('#bell-loading [role="alert"]').innerText();
      expect(await restart.count()).toBe(0);
      expect(await page.locator('#bell-load-back').count()).toBe(0);
      expect(alert).toContain('Не вдалося завантажити');
      await page.locator('#bell-load-retry').tap();
      await page.waitForFunction(() => window.__bell !== undefined);
      await page.evaluate(() => window.__bell!.ready);
      expect(await page.locator('#bell-loading').count()).toBe(0);
    },
  );
}

/** The artwork is independent of the menu bundle. A missing chunk must leave a usable button. */
export async function checkMenuDownload(browser: Browser) {
  await withBlockedBundle(
    browser,
    '/',
    /\/assets\/start-screen-[^/]+\.js$/,
    async (page, failDownload) => {
      expect(await page.locator('#start-screen').count()).toBe(0);
      failDownload();
      await page.locator('#bell-load-retry').tap();
      await page.locator('#start-screen').waitFor();
      expect(await page.locator('.city-art').count()).toBe(1);
      expect(await page.locator('.start__menu [data-mode=drive].city-button--on').isVisible()).toBe(
        true,
      );
      expect(await page.locator('#bell-loading').count()).toBe(0);
    },
  );
}

/** The engine downloads during a slow HUD request, but cannot start without the styles. */
export async function checkHudDownload(browser: Browser) {
  await withBlockedBundle(
    browser,
    '/fly?webgpu=0&quality=low&radius=60',
    /\/assets\/hud-parts-[^/]+\.css$/,
    async (page, failDownload) => {
      expect(await page.evaluate(() => window.__bell === undefined)).toBe(true);
      failDownload();
      await page.locator('#bell-load-retry').waitFor();
      expect(await page.evaluate(() => window.__bell === undefined)).toBe(true);
    },
    /\/assets\/app-[^/]+\.js$/,
  );
}

/** The game module can arrive successfully and still reject before creating a scene. */
export async function checkEarlyFailure(browser: Browser) {
  const page = await browser.newPage({ viewport: { width: 414, height: 715 }, hasTouch: true });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.route(
      /\/assets\/app-[^/]+\.js$/,
      route =>
        route.fulfill({
          contentType: 'text/javascript',
          body: 'export async function startApp() { throw new Error("driver unavailable"); }',
        }),
      { times: 1 },
    );
    await page.goto(PREVIEW_URL + '/fly?webgpu=0&quality=low&radius=60');
    const text = await page.locator('#bell-loading [role="alert"]').innerText();
    expect(text).toContain('Не вдалося завантажити');
    expect(text).not.toContain('driver unavailable');
    await page.locator('#bell-load-retry').tap();
    await page.waitForFunction(() => window.__bell !== undefined);
    await page.evaluate(() => window.__bell!.ready);
    expect(await page.locator('#bell-loading').count()).toBe(0);
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
}
