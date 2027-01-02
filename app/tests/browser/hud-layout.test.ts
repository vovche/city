// The HUD on three screens: nothing covers anything in any mode, the car radio follows the car,
// and Escape opens the dashboard only when no panel needs it.
import { afterAll, afterEach, beforeAll, expect, test } from 'bun:test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import {
  buildClient,
  launchChrome,
  openClient,
  OUTPUT_DIR,
  PREVIEW_URL,
  startPreview,
  type OpenOptions,
} from '../../tools/shots';
import { readHudLayout } from './layout';
import { checkTouchRadio } from './touch-radio';
import { checkPedals, checkWalkAndRun } from './touch-drive';

const SCREENS = [
  { name: 'desktop', width: 1920, height: 1080, touch: false },
  { name: 'portrait', width: 390, height: 844, touch: true },
  { name: 'landscape', width: 844, height: 390, touch: true },
] as const;
type Screen = { name: string; width: number; height: number; touch: boolean };

const ACTION_LIMIT_MS = 15_000;

let browser: Browser;
let stop: (() => void) | undefined;
/** Silence that counts as a playing stream. */
const WAV = silentWav(20);

function silentWav(seconds: number): Buffer {
  const rate = 8000;
  const samples = rate * seconds;
  const wav = Buffer.alloc(44 + samples, 128);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples, 40);
  return wav;
}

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

// A failed test must not leave its pages rendering beside the next one.
afterEach(async () => {
  await Promise.all(browser.contexts().map(context => context.close()));
});

/** Radio stations answer with a local sound: the test needs no internet. */
async function open(screen: Screen, options: OpenOptions): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: screen.width, height: screen.height },
    hasTouch: screen.touch,
    isMobile: screen.touch,
  });
  await context.route(
    url => url.origin !== PREVIEW_URL && url.protocol === 'https:',
    route => route.fulfill({ contentType: 'audio/wav', body: WAV }),
  );
  const page = await openClient(context, { ...options, ...screen });
  page.setDefaultTimeout(ACTION_LIMIT_MS);
  return page;
}

async function expectClean(page: Page, shot: string, shown: string[]): Promise<void> {
  // One frame for the layout to follow the state.
  await page.evaluate(
    () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  await page.screenshot({ path: resolve(OUTPUT_DIR, `hud-${shot}.png`) });
  const { visible, problems } = await readHudLayout(page);
  expect({ shot, problems }).toEqual({ shot, problems: [] });
  for (const name of shown)
    expect({ shot, name, found: visible.some(v => v.includes(name)) }).toEqual({
      shot,
      name,
      found: true,
    });
}

const setDiag = (page: Page, on: boolean): Promise<void> =>
  page.evaluate(value => {
    for (const key of ['fps', 'extended', 'engine'])
      document.querySelector<HTMLInputElement>(`#bell-diag-${key}`)!.checked !== value &&
        document.querySelector<HTMLInputElement>(`#bell-diag-${key}`)!.click();
  }, on);

for (const screen of SCREENS) {
  const { name, touch } = screen;
  test(`drive, ${name}: car, radio, panels, on foot`, async () => {
    const page = await open(screen, { mode: 'drive', query: 'quality=low&radius=60&minimal=0' });
    await page.waitForFunction(() => window.__bell!.city?.().mode === 'driving');
    // The first gesture frees a blocked autoplay.
    // A key on desktop: a click would lock the mouse.
    if (touch) await page.touchscreen.tap(screen.width / 2, screen.height / 2);
    else await page.keyboard.press('KeyC');
    await page.locator('#bell-station').waitFor();
    await expectClean(page, `${name}-drive`, [
      'bell-station',
      'bell-speed',
      'bell-hud-top',
      ...(touch ? ['bell-touch-pad'] : ['bell-drive-map', 'bell-drive-hint']),
    ]);
    expect(await page.locator('#bell-radio-play').getAttribute('data-playing')).toBe('true');
    await page.locator('#bell-station').waitFor({ state: 'hidden' });

    await setDiag(page, true);
    await page.locator('.bell-radio__toggle').click();
    await expectClean(page, `${name}-drive-radio`, ['bell-radio__panel', 'bell-diag']);
    await page.locator('[data-station=kiss-fm]').click();
    await page.locator('#bell-station', { hasText: 'Kiss FM' }).waitFor();
    await page.keyboard.press('Escape');
    expect(await page.locator('.bell-radio__panel').isVisible()).toBe(false);
    expect(await page.locator('#bell-dashboard').isVisible()).toBe(false);
    await setDiag(page, false);

    // Out of the car the radio is gone; back in, the same car plays its own station.
    if (touch) {
      expect(await page.getByRole('button', { name: 'Нітро', exact: true }).isVisible()).toBe(true);
      await page.getByRole('button', { name: 'Вийти', exact: true }).tap();
    } else await page.keyboard.press('KeyG');
    await page.locator('#bell-radio-play').waitFor({ state: 'hidden' });
    await expectClean(page, `${name}-foot`, touch ? ['bell-touch-pad'] : ['bell-foot-hint']);
    expect(await page.locator('.bell-speed').isVisible()).toBe(false);
    if (touch) {
      expect(await page.getByRole('button', { name: 'Біг', exact: true }).isVisible()).toBe(true);
      expect(await page.getByRole('button', { name: /Нітро/ }).count()).toBe(0);
      await page.getByRole('button', { name: 'Сісти', exact: true }).tap();
    } else await page.keyboard.press('KeyG');
    await page.locator('#bell-station', { hasText: 'Kiss FM' }).waitFor();
    // Switched off in this car it stays off after getting in again and on the next visit.
    await page.locator('#bell-radio-play').click();
    expect(await page.locator('#bell-radio-play').getAttribute('data-playing')).toBe('false');
    const saved = await page.evaluate(() => localStorage.getItem('bell-car-radio-v1'));
    expect(JSON.parse(saved!)).toEqual({ start: { on: false, stationId: 'kiss-fm' } });

    // The visible button opens the dashboard on every device.
    await page.locator('#bell-settings-open').click();
    await page.locator('#bell-dashboard').waitFor();
    await page.screenshot({ path: resolve(OUTPUT_DIR, `dashboard-${name}.png`) });
    expect(
      await page.evaluate(() => {
        const sheet = document.querySelector('.dash__sheet')!.getBoundingClientRect();
        const modes = document.querySelector('.dash__modes')!.getBoundingClientRect();
        const dialog = document.querySelector('.dash')!;
        return {
          apart: modes.right <= sheet.left || modes.bottom <= sheet.top + 1,
          fits: sheet.bottom <= innerHeight && dialog.scrollWidth <= innerWidth,
        };
      }),
    ).toEqual({ apart: true, fits: true });
    await page.locator('#bell-tab-sound').click();
    await page.screenshot({ path: resolve(OUTPUT_DIR, `dashboard-${name}-sound.png`) });
    await page.locator('#bell-settings-radio').click();
    await page.keyboard.press('Escape');
    await page.locator('#bell-dashboard').waitFor({ state: 'hidden' });
    expect(await page.locator('.bell-radio__toggle').isVisible()).toBe(false);
    expect(await page.evaluate(() => window.__bell!.errors)).toEqual([]);
    await page.context().close();
  });

  test(`panels, ${name}: coordinates, appearance, city map`, async () => {
    const page = await open(screen, { query: 'drive=0&quality=low&radius=60&minimal=0' });
    const panels = [
      ['bell-settings-coordinates', 'bell-coords__panel'],
      ['bell-settings-appearance', 'bell-appearance'],
    ] as const;
    for (const [row, panel] of panels) {
      await page.locator('#bell-settings-open').click();
      await page.locator(`#${row}`).click();
      await expectClean(page, `${name}-${panel}`, [panel]);
      if (panel === 'bell-appearance') {
        const editor = page.locator('.bell-appearance');
        const age = editor.getByRole('combobox', { name: 'Вік героя' });
        await editor.getByRole('button', { name: 'Чоловік', exact: true }).click();
        await age.selectOption('25');
        expect(await age.inputValue()).toBe('25');
        await age.selectOption('26');
        expect(
          await page.evaluate(() => JSON.parse(localStorage.getItem('bell-appearance')!).age),
        ).toBe(26);
        await expectClean(page, `${name}-hero-age`, [panel]);
        await editor.getByRole('button', { name: 'Юнак', exact: true }).click();
        expect(await age.count()).toBe(0);
      }
      await page.keyboard.press('Escape');
      expect(await page.locator(`.${panel}`).isVisible()).toBe(false);
      expect(await page.locator('#bell-dashboard').isVisible()).toBe(false);
    }
    await page.locator('#bell-map-toggle').click();
    await page.locator('#bell-map-search').waitFor();
    await expectClean(page, `${name}-map`, []);

    const search = page.locator('#bell-map-search');
    const station = 'Вокзал Охтирка';
    const guide = page.locator('.bell-waypoint');
    const position = () => page.evaluate(() => window.__bell!.player.get());
    const before = await position();
    await search.fill(station);
    await page.locator('.bell-map__item-main').click();
    await page.getByRole('button', { name: 'Поставити мітку' }).click();
    await guide.waitFor();
    expect(await guide.textContent()).toContain(station);
    expect(await guide.locator('b').textContent()).toContain('км');
    const after = await position();
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(1);
    await expectClean(page, `${name}-waypoint`, ['bell-waypoint']);

    await page.locator('#bell-map-toggle').click();
    await search.fill('---');
    expect(await page.locator('.bell-map__selection').isVisible()).toBe(false);
    expect(await page.locator('.bell-map__clear-pin').textContent()).toContain(station);
    // The map is centred on the station. Pick a different point to replace it.
    await page.locator('.bell-map__canvas').click({ position: { x: 80, y: 145 } });
    await page.getByRole('button', { name: 'Замінити мітку' }).click();
    await page.waitForFunction(() =>
      document.querySelector('.bell-waypoint span')?.textContent?.includes(','),
    );
    await page.locator('#bell-map-toggle').click();
    await page.getByRole('button', { name: 'Зняти мітку' }).click();
    await guide.waitFor({ state: 'hidden' });
    await page.keyboard.press('Escape');
    expect(await page.locator('#bell-map-search').isVisible()).toBe(false);
    expect(await page.locator('#bell-dashboard').isVisible()).toBe(false);
    await page.context().close();
  });

  test(`fly and build, ${name}`, async () => {
    const [fly, build] = await Promise.all([
      open(screen, { mode: 'fly', query: 'quality=low&radius=60&minimal=0' }),
      open(screen, { mode: 'build', query: 'quality=low&radius=60&minimal=0' }),
    ]);
    await setDiag(fly, true);
    await expectClean(fly, `${name}-fly`, [
      'bell-speed',
      'bell-diag',
      touch ? 'bell-touch-fly-hint' : 'bell-fly-hint',
    ]);
    expect(await fly.locator('.bell-radio__toggle').isVisible()).toBe(false);
    await fly.keyboard.press('Escape');
    await fly.locator('#bell-dashboard').waitFor();
    expect(await fly.locator('#bell-dashboard [data-mode=drive]').getAttribute('href')).toBe(
      '/drive',
    );
    await fly.context().close();

    await build.waitForFunction(() => window.__bell!.build !== undefined);
    await expectClean(build, `${name}-build`, ['bell-edit', 'bell-build-stats', 'bell-hud-top']);
    for (const category of ['roads', 'buildings', 'nature']) {
      await build.locator(`[data-category=${category}]`).click();
      await expectClean(build, `${name}-build-${category}`, ['bell-build-bar']);
    }
    await build.context().close();
  });
}

test('Escape: the editor first, then the dashboard; a lost mouse lock opens it at once', async () => {
  const page = await open(SCREENS[0], { mode: 'build', query: 'quality=low&radius=60' });
  await page.waitForFunction(() => window.__bell!.build !== undefined);
  const dashboard = page.locator('#bell-dashboard');
  await page.locator('[data-category=roads]').click();
  await page.locator('.bell-plan__actions .bell-plan__primary:visible').click();
  await page.mouse.click(900, 500);
  await page.keyboard.press('Escape');
  expect(await dashboard.isVisible()).toBe(false);
  await page.keyboard.press('Escape');
  await dashboard.waitFor();
  // The editor's shortcuts are quiet under the dashboard.
  const category = await page.evaluate(() => window.__bell!.build!.category());
  await page.keyboard.press('4');
  expect(await page.evaluate(() => window.__bell!.build!.category())).toBe(category);
  await page.keyboard.press('Escape');
  await dashboard.waitFor({ state: 'hidden' });
  await page.context().close();

  const game = await open(SCREENS[0], { query: 'drive=0&quality=low&radius=60' });
  await game.mouse.click(900, 500);
  await game.waitForFunction(() => document.pointerLockElement !== null);
  // The browser itself releases the lock on Escape and sends no key.
  await game.evaluate(() => document.exitPointerLock());
  await game.locator('#bell-dashboard').waitFor();
  await game.keyboard.press('Escape');
  await game.locator('#bell-dashboard').waitFor({ state: 'hidden' });
  await game.context().close();
});

test('the car radio fits above the pedals or beside them after rotation', async () => {
  const page = await open(SCREENS[1], { query: 'quality=low&radius=60&audio=0&minimal=0' });
  await checkTouchRadio(page);
  await page.context().close();
});

test('car orbit, portrait: a right-thumb swipe circles the stationary car', async () => {
  const page = await open(SCREENS[1], { mode: 'drive', query: 'quality=high&radius=60&minimal=0' });
  const view = (name: string) => page.getByRole('button', { name: 'Вид ' + name, exact: true });
  await view('ззаду').tap();
  const centre = await page.evaluate(() => window.__bell!.drive!.pose().x);
  await page.waitForFunction(x => window.__bell!.camera.get().x < x - 5, centre);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 325, y: 430 }],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: 150, y: 430 }],
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForFunction(x => window.__bell!.camera.get().x > x + 1, centre);
  await expectClean(page, 'portrait-orbit', ['bell-touch-pad']);
  expect(await page.evaluate(() => window.__bell!.drive!.pose().x)).toBeCloseTo(centre);
  await view('навколо машини').tap();
  await view('здалеку').tap();
  await view('з місця водія').waitFor();
  await expectClean(page, 'portrait-cockpit', ['bell-touch-pad']);
  expect(
    Math.abs((await page.evaluate(() => window.__bell!.camera.get().x)) - centre),
  ).toBeLessThan(1);
  await view('з місця водія').tap();
  await view('ззаду').waitFor();
  await page.context().close();
});

test('thumb hint takes no touches, steers the car and stays gone on rotation', async () => {
  const page = await open(SCREENS[1], { mode: 'drive', query: 'quality=low&radius=60&minimal=0' });
  await page.waitForFunction(() => window.__bell!.city?.().mode === 'driving');
  const guide = page.locator('.bell-stick-guide');
  await guide.waitFor();
  const box = (await guide.locator('svg').boundingBox())!;
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const drag = await page.context().newCDPSession(page);
  await drag.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await drag.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: point.x + 14, y: point.y - 78 }],
  });
  await page.waitForFunction(() => window.__bell!.drive!.pose().speed > 1);
  await drag.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await guide.waitFor({ state: 'hidden' });
  for (const { width, height } of [SCREENS[2], { width: 320, height: 568 }]) {
    await page.setViewportSize({ width, height });
    await expectClean(page, `rotate-${width}`, ['bell-status', 'bell-speed', 'bell-touch-pad']);
    expect(await guide.isVisible()).toBe(false);
    const meter = await page.locator('.bell-economy__food').boundingBox();
    expect(meter!.height).toBeLessThan(30);
    expect((await page.locator('.bell-economy__bag').boundingBox())!.width).toBeGreaterThanOrEqual(
      44,
    );
  }
  await page.context().close();
});

test('two-thumb drive: brake slide, stationary hold, reverse, cancel and rotate', async () => {
  const page = await open(SCREENS[1], {
    mode: 'drive',
    query: 'quality=low&radius=60&audio=0&minimal=0',
  });
  await checkPedals(page);
  await expectClean(page, 'pedals-landscape', ['bell-speed', 'bell-touch-pad']);
  for (const [width, height] of [
    [568, 320],
    [667, 375],
    [844, 390],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expectClean(page, 'orders-' + width, ['bell-orders', 'bell-touch-pad']);
    const job = page.getByRole('button', { name: 'Замовлення', exact: true });
    const box = await job.boundingBox();
    expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
    if (width === 568) {
      const line = page.locator('.bell-orders__line');
      await line.evaluate(e => {
        e.removeAttribute('hidden');
        e.textContent = 'Дякую! Прошу не поспішати на поворотах, щоб обід доїхав теплим.';
      });
      const bounds = await line.boundingBox();
      expect(bounds!.x + bounds!.width).toBeLessThan(width * 0.42);
      await line.evaluate(e => {
        e.setAttribute('hidden', '');
      });
    }
  }
  await checkWalkAndRun(page);
  await page.context().close();
});

test('watching football replaces navigation, leaving the field restores it', async () => {
  const page = await open(
    { ...SCREENS[0], width: 1050, height: 610 },
    {
      mode: 'drive',
      query: 'quality=low&minimal=0&freecam=208,31,1464,2.17,0',
    },
  );
  const score = page.locator('.bell-match-score');
  await score.waitFor({ timeout: 60000 });
  expect(await score.innerText()).toContain('Брісбен Рор');
  const navigation = page.locator(
    '.bell-speed:visible, #bell-place:visible, #bell-drive-map:visible',
  );
  expect(await navigation.count()).toBe(0);
  await page.getByRole('button', { name: 'Гол', exact: true }).click();
  await score.locator('time[data-replay]').waitFor();
  expect(await navigation.count()).toBe(0);
  await page.keyboard.press('Escape');
  await page.evaluate(() =>
    window.__bell!.camera.set({ x: 208, y: 45, z: 1210, yaw: 0, pitch: 0 }),
  );
  await score.waitFor({ state: 'hidden' });
  expect(await navigation.count()).toBe(3);
  await page.context().close();
}, 120000);

test('by winter the stadium plays hockey, with its goals to watch again', async () => {
  const page = await open(
    { ...SCREENS[0], width: 1050, height: 610 },
    {
      mode: 'drive',
      query: 'quality=low&minimal=0&season=winter&freecam=208,31,1464,2.17,0',
    },
  );
  const score = page.locator('.bell-match-score');
  await score.waitFor({ timeout: 60000 });
  expect(await score.innerText()).toContain('Хуртовина');
  await page.getByRole('button', { name: 'Гол', exact: true }).click();
  await score.locator('time[data-replay]').waitFor();
  await page.keyboard.press('Escape');
  await score.locator('time:not([data-replay])').waitFor();
  await page.context().close();
}, 120000);
