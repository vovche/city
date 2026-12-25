// The production build in a real browser: the start screen and the three modes on the real map.
// One build and one browser for the whole file.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import type { CityMode } from '../../src/app/params';
import {
  buildClient,
  launchChrome,
  openClient,
  OUTPUT_DIR,
  PREVIEW_URL,
  startPreview,
  type OpenOptions,
} from '../../tools/shots';

const MODES: readonly CityMode[] = ['drive', 'fly', 'build'];
const MOVE_LIMIT_MS = 60_000;

let browser: Browser;
let stop: (() => void) | undefined;

beforeAll(async () => {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  if (process.env.BELL_SKIP_BUILD !== '1') await buildClient();
  stop = await startPreview();
  browser = await launchChrome();
});
afterAll(async () => {
  await browser?.close();
  stop?.();
});

const shot = (page: Page, name: string): Promise<Buffer> =>
  page.screenshot({ path: resolve(OUTPUT_DIR, `${name}.png`) });

/** Everything the page asked for and did not get. */
function watchFailures(page: Page): string[] {
  const failures: string[] = [];
  page.on('pageerror', error => failures.push(`pageerror: ${error.message}`));
  page.on('response', r => {
    if (r.status() >= 400) failures.push(`${r.status()} ${r.url()}`);
  });
  return failures;
}

async function inMode<T>(options: OpenOptions, body: (page: Page) => Promise<T>): Promise<T> {
  const page = await openClient(browser, options);
  try {
    return await body(page);
  } finally {
    await page.close();
  }
}

/** Elements that leave the viewport or cover each other. */
function layoutProblems(page: Page, selectors: string[]): Promise<string[]> {
  return page.evaluate(names => {
    const boxes = names.flatMap(name => {
      const el = document.querySelector(name);
      const box = el?.getBoundingClientRect();
      return box && box.width > 0 && box.height > 0 ? [{ name, box }] : [];
    });
    const problems: string[] = [];
    for (const { name, box } of boxes)
      if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight)
        problems.push(`${name} leaves the screen`);
    boxes.forEach((a, i) => {
      for (const b of boxes.slice(i + 1))
        if (
          a.box.left < b.box.right &&
          b.box.left < a.box.right &&
          a.box.top < b.box.bottom &&
          b.box.top < a.box.bottom
        )
          problems.push(`${a.name} covers ${b.name}`);
    });
    return problems;
  }, selectors);
}

const START_PARTS = [
  '.start__title',
  '.start__menu [data-mode=drive]',
  '.start__menu [data-mode=build]',
  '#start-settings',
];

for (const [name, width, height, touch] of [
  ['desktop', 1280, 720, false],
  ['full-hd', 1920, 1080, false],
  ['portrait', 390, 844, true],
  ['landscape-phone', 740, 360, true],
] as const) {
  test(`start screen: ${name}`, async () => {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch });
    const failures = watchFailures(page);
    const requests: string[] = [];
    page.on('request', r => requests.push(r.url()));
    await page.goto(`${PREVIEW_URL}/?quality=low`);
    await page.locator('#start-screen').waitFor();
    await page.waitForFunction(() => {
      const art = document.querySelector<HTMLImageElement>('.city-art');
      return art?.complete && art.naturalWidth > 0;
    });
    expect(await page.title()).toBe('Місто-герой');
    expect(await page.getByRole('heading', { level: 1 }).textContent()).toBe('Місто-герой');
    expect(await layoutProblems(page, START_PARTS)).toEqual([]);
    const art = requests.filter(url => url.includes('start-bg'));
    expect(art).toHaveLength(1);
    expect(art[0]!.includes('portrait')).toBe(height > width);
    await shot(page, `start-${name}`);
    // The menu itself downloads neither the map nor the engine.
    expect(requests.filter(url => url.includes('/okhtyrka/'))).toEqual([]);
    await page.locator('#start-settings').click();
    await page.locator('#bell-dashboard').waitFor();
    await shot(page, `start-${name}-settings`);
    // A choice is saved for every mode and replaces the one in the address.
    // The free flight is a secret address: the menu does not offer it.
    expect(await page.locator('[data-mode=fly]').count()).toBe(0);
    const build = page.locator('.start__menu [data-mode=build]');
    expect(await build.getAttribute('href')).toBe('/build?quality=low');
    await page.locator('#bell-tab-graphics').click();
    await page.locator('#bell-settings-quality [data-value=high]').click();
    expect(await build.getAttribute('href')).toBe('/build');
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem('bell.preferences')!).quality),
    ).toBe('high');
    expect(failures).toEqual([]);
    await page.close();
  });
}

test('start screen: keyboard, mouse and touch all open a mode', async () => {
  const open = async (touch: boolean): Promise<Page> => {
    const page = await browser.newPage({ hasTouch: touch });
    // The destination itself is covered below: here only the address matters.
    await page.route('**/okhtyrka/**', route => route.abort());
    await page.goto(`${PREVIEW_URL}/`);
    await page.locator('#start-screen').waitFor();
    return page;
  };
  const keyboard = await open(false);
  await keyboard.keyboard.press('ArrowDown');
  await keyboard.keyboard.press('Enter');
  await keyboard.waitForURL('**/build', { waitUntil: 'commit' });
  await keyboard.close();
  const mouse = await open(false);
  await mouse.locator('.start__menu [data-mode=build]').click({ noWaitAfter: true });
  await mouse.waitForURL('**/build', { waitUntil: 'commit' });
  await mouse.close();
  const touch = await open(true);
  await touch.locator('.start__menu [data-mode=drive]').tap({ noWaitAfter: true });
  await touch.waitForURL('**/drive', { waitUntil: 'commit' });
  await touch.close();
});

for (const mode of MODES) {
  test(`/${mode} loads the city without a missing file or an error`, async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(180_000);
    const failures = watchFailures(page);
    await page.goto(`${PREVIEW_URL}/${mode}?quality=low`);
    await page.waitForFunction(() => window.__bell !== undefined);
    await page.evaluate(() => window.__bell!.ready);
    await page.evaluate(() => window.__bell!.worldComplete);
    expect(await page.locator('#start-screen').count()).toBe(0);
    expect(await page.locator('#bell-loading').count()).toBe(0);
    if (mode === 'build') await page.waitForFunction(() => window.__bell!.build !== undefined);
    await shot(page, `mode-${mode}`);
    const stats = await page.evaluate(() => window.__bell!.stats());
    // The pages of the town are no meshes; there the tiles in memory say that it stands.
    if (mode === 'build') expect(stats.meshes).toBeGreaterThan(50);
    else expect(stats.tiles!.loaded).toBeGreaterThan(5);
    expect(await page.evaluate(() => window.__bell!.errors)).toEqual([]);
    expect(failures).toEqual([]);
    await page.close();
  });
}

test('on foot: walking, tab switch, HUD keys and the appearance editor', async () => {
  await inMode({ query: 'drive=0&quality=low&touch=0&radius=60' }, async page => {
    const position = () => page.evaluate(() => window.__bell!.player.get());
    const walk = async (): Promise<void> => {
      const from = await position();
      await page.keyboard.down('KeyW');
      await page.waitForFunction(
        p => {
          const now = window.__bell!.player.get();
          return Math.hypot(now.x - p.x, now.z - p.z) > 0.3;
        },
        from,
        { timeout: MOVE_LIMIT_MS },
      );
      await page.keyboard.up('KeyW');
    };
    const standsStill = async (): Promise<void> => {
      await page.waitForTimeout(500);
      const from = await position();
      await page.waitForTimeout(700);
      const to = await position();
      expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeLessThan(0.05);
    };
    const hide = (hidden: boolean) =>
      page.evaluate(value => {
        Object.defineProperty(document, 'hidden', { value, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);

    await walk();
    // A key held while the tab goes to the background must not keep walking after the return.
    await page.keyboard.down('KeyW');
    await hide(true);
    await standsStill();
    await hide(false);
    await standsStill();
    await page.keyboard.up('KeyW');

    const minimal = () => page.evaluate(() => document.body.classList.contains('bell--minimal'));
    const before = await minimal();
    await page.keyboard.press('KeyU');
    expect(await minimal()).toBe(!before);

    await page.locator('#bell-settings-open').click();
    await page.locator('#bell-settings-appearance').click();
    await page.keyboard.down('KeyW');
    await standsStill();
    await page.keyboard.up('KeyW');
    await page.keyboard.press('Escape');
    await walk();
    expect(await page.evaluate(() => window.__bell!.errors)).toEqual([]);
  });
});

test('orbit camera: the mouse turns the view only, walking follows the view', async () => {
  await inMode({ query: 'drive=0&quality=low&camera=orbit&radius=60' }, async page => {
    const pose = () =>
      page.evaluate(() => ({
        player: window.__bell!.player.get(),
        camera: window.__bell!.camera.get(),
      }));
    await page.mouse.click(640, 350);
    await page.waitForFunction(() => document.pointerLockElement !== null);
    const before = await pose();
    await page.mouse.move(820, 310);
    await page.waitForFunction(
      yaw => Math.abs(window.__bell!.camera.get().yaw - yaw) > 0.2,
      before.camera.yaw,
    );
    const looked = await pose();
    expect(looked.player.yaw).toBeCloseTo(before.player.yaw, 4);
    await page.keyboard.down('KeyW');
    await page.waitForFunction(from => {
      const now = window.__bell!.player.get();
      return Math.hypot(now.x - from.x, now.z - from.z) > 0.3;
    }, looked.player);
    await page.keyboard.up('KeyW');
    const moved = await pose();
    expect(Math.cos(moved.player.yaw - looked.camera.yaw)).toBeGreaterThan(0.99);
  });
});

test('a failed load says so in plain words and «Повторити» really retries', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
  page.setDefaultTimeout(180_000);
  let failing = true;
  await page.route('**/okhtyrka/world.json*', route =>
    failing ? route.abort('connectionfailed') : route.continue(),
  );
  await page.goto(`${PREVIEW_URL}/fly?quality=low&radius=60`);
  const retry = page.locator('#bell-load-retry');
  await retry.waitFor();
  await shot(page, 'load-failed');
  const text = await page.locator('#bell-loading').innerText();
  expect(text).toContain('Не вдалося завантажити місто');
  expect(text).not.toMatch(/glb|json|hash|Error|http/i);
  failing = false;
  await Promise.all([page.waitForEvent('load'), retry.click()]);
  await page.getByText('Будуємо місто…').waitFor();
  await page.waitForFunction(
    () => document.querySelector<HTMLImageElement>('.city-art')?.naturalWidth,
  );
  await shot(page, 'loading');
  await page.waitForFunction(() => window.__bell !== undefined);
  await page.evaluate(() => window.__bell!.ready);
  expect(await page.locator('#bell-loading').count()).toBe(0);
  await page.close();
});
