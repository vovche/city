// The production build in a real browser: the start screen and the three modes on the real map.
// One build and one browser for the whole file.
import { checkLaunchSettings, checkLobby, checkMenuControls } from './menu-checks';
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { checkLandmark } from './landmark';
import { checkDrivingMirrors } from './driving-mirrors';
import {
  checkEarlyFailure,
  checkHudDownload,
  checkLoadingScreen,
  checkMenuDownload,
} from './loading-screen';
import { checkLostContext } from './lost-context';
import { checkWebGL1 } from './webgl1';
import { checkPhoneCanvas } from './phone-canvas';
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
  '.start__city',
  '.start__version',
  '.start__title',
  '.start__menu [data-mode=drive]',
  '#start-friends',
  '.start__keys',
  '#start-settings',
];

for (const [name, width, height, touch] of [
  ['desktop', 1280, 720, false],
  ['full-hd', 1920, 1080, false],
  ['portrait', 390, 844, true],
  ['landscape-phone', 740, 360, true],
  ['iphone11', 414, 896, true],
  ['iphone11-browser', 414, 715, true],
  ['iphone11-landscape', 896, 414, true],
  ['short-landscape', 808, 326, true],
] as const) {
  test(`start screen: ${name}`, async () => {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch });
    const failures = watchFailures(page);
    const requests: string[] = [];
    page.on('request', r => requests.push(r.url()));
    await Promise.all([
      page.waitForRequest(/\/assets\/app-[^/]+\.js$/),
      page.goto(`${PREVIEW_URL}/?quality=low`),
    ]);
    await page.locator('#start-screen').waitFor();
    await page.waitForFunction(() => {
      const art = document.querySelector<HTMLImageElement>('.city-art');
      return art?.complete && art.naturalWidth > 0;
    });
    expect(await page.title()).toBe('Місто-герой');
    expect(await page.getByRole('heading', { level: 1 }).textContent()).toBe('Місто-герой');
    expect(await layoutProblems(page, START_PARTS)).toEqual([]);
    if (touch) {
      const tappable = await page.locator('.start__menu .city-button').evaluateAll(buttons =>
        buttons.map(button => {
          const { x, y, width, height } = button.getBoundingClientRect();
          return (
            height >= 44 &&
            width >= 44 &&
            button.contains(document.elementFromPoint(x + width / 2, y + height / 2))
          );
        }),
      );
      // «Міста» is there only when the build has the map of another town.
      const towns = await page.locator('#start-towns').count();
      expect(tappable).toEqual(Array(3 + towns).fill(true));
    }
    const art = requests.filter(url => url.includes('start-bg'));
    expect(art).toHaveLength(1);
    expect(art[0]!.includes('portrait')).toBe(height > width);
    await shot(page, `start-${name}`);
    // Only shared modules load behind the menu. The town and scene wait for launch.
    expect(requests.filter(url => /\/(okhtyrka|kamianets|poltava|sumy)\//.test(url))).toEqual([]);
    expect(await page.evaluate(() => window.__bell)).toBeUndefined();
    await page.locator('#start-settings').click();
    await page.locator('#bell-dashboard').waitFor();
    await shot(page, `start-${name}-settings`);
    // A choice is saved for every mode and replaces the one in the address.
    // The editor and the free flight are secret addresses: the menu does not offer them.
    expect(await page.locator('[data-mode=fly], [data-mode=build]').count()).toBe(0);
    const drive = page.locator('.start__menu [data-mode=drive]');
    expect(await drive.getAttribute('href')).toBe('/drive?quality=low');
    await page.locator('#bell-tab-graphics').click();
    await page.locator('#bell-settings-quality [data-value=high]').click();
    expect(await drive.getAttribute('href')).toBe('/drive');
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
    if (touch) {
      // WebKit can decline to focus the Play link when the document first loads.
      await page.addInitScript(() => {
        HTMLAnchorElement.prototype.focus = () => {};
      });
    }
    // The destination itself is covered below: here only the address matters.
    await page.route('**/okhtyrka/**', route => route.abort());
    await page.goto(`${PREVIEW_URL}/`);
    await page.locator('#start-screen').waitFor();
    return page;
  };
  const keyboard = await open(false);
  await keyboard.keyboard.press('ArrowDown');
  expect(
    await keyboard.locator('.start__menu .city-button').nth(1).getAttribute('class'),
  ).toContain('--on');
  await keyboard.keyboard.press('ArrowUp');
  await keyboard.keyboard.press('Enter');
  await keyboard.waitForURL('**/drive', { waitUntil: 'commit' });
  await keyboard.close();
  const mouse = await open(false);
  await mouse.locator('.start__menu [data-mode=drive]').click({ noWaitAfter: true });
  await mouse.waitForURL('**/drive', { waitUntil: 'commit' });
  await mouse.close();
  const touch = await open(true);
  expect(await touch.locator('.start__menu [data-mode=drive].city-button--on').count()).toBe(1);
  await touch.keyboard.press('ArrowDown');
  expect(await touch.locator('.start__menu .city-button').nth(1).getAttribute('class')).toContain(
    '--on',
  );
  expect(await touch.locator('.start__menu .city-button--on').count()).toBe(1);
  await touch.locator('.start__menu [data-mode=drive]').tap({ noWaitAfter: true });
  await touch.waitForURL('**/drive', { waitUntil: 'commit' });
  await touch.close();
});

const isHomeSheet = (url: string) => new URL(url).pathname === '/assets/things/home-interiors.webp';

test('high detail shares one residential interior sheet across the loaded pages', async () => {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.setDefaultTimeout(180_000);
  const responses: number[] = [];
  page.on('response', r => {
    if (isHomeSheet(r.url())) responses.push(r.status());
  });
  try {
    await page.goto(
      `${PREVIEW_URL}/drive?city=pages&quality=high&gov=0&frozen=1&freecam=306,19.8,254,-1.602,0.012`,
    );
    await page.waitForFunction(() => window.__bell !== undefined);
    await page.evaluate(() => window.__bell!.ready);
    await page.evaluate(() => window.__bell!.worldComplete);
    expect(responses).toEqual([200]);
    expect(await page.evaluate(() => window.__bell!.shaderErrors())).toEqual([]);
    expect(await page.evaluate(() => window.__bell!.errors)).toEqual([]);
  } finally {
    await page.close();
  }
}, 180_000);

for (const mode of MODES) {
  test(`/${mode} loads the city without a missing file or an error`, async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(180_000);
    const failures = watchFailures(page);
    let rooms = 0;
    page.on('request', r => {
      if (isHomeSheet(r.url())) rooms++;
    });
    await page.goto(`${PREVIEW_URL}/${mode}?quality=low`);
    await page.waitForFunction(() => window.__bell !== undefined);
    await page.evaluate(() => window.__bell!.ready);
    await page.evaluate(() => window.__bell!.worldComplete);
    expect(await page.locator('#start-screen').count()).toBe(0);
    expect(await page.locator('#bell-loading').count()).toBe(0);
    if (mode === 'build') await page.waitForFunction(() => window.__bell!.build !== undefined);
    if (mode === 'drive') {
      await page.waitForFunction(() => window.__bell!.city!().mode === 'driving');
      await page.waitForFunction(() => (window.__bell!.replays()?.stats().samples ?? 0) >= 18);
      const first = await page.evaluate(async () => {
        const replays = window.__bell!.replays()!;
        if (!(await replays.saveLast())) return null;
        const entry = (await replays.library.list())[0]!;
        const clip = await replays.library.load(entry.meta.id);
        return clip?.tracks.find(t => t.first === 0 && t.key.startsWith('me/'))?.key;
      });
      expect(first).toBe('me/car');
    }
    await shot(page, `mode-${mode}`);
    if (mode === 'drive') {
      // Low keeps a cockpit for the car we occupy, too. Changing camera
      // must work with the public controls without a scene reload.
      const distance = () =>
        page.evaluate(() => {
          const car = window.__bell!.drive!.pose();
          const [x, y, z] = window.__bell!.camera.inspect().position;
          return Math.hypot(x - car.x, y - car.y, z - car.z);
        });
      const cycle = async () => {
        await page.keyboard.press('v');
        await page.evaluate(() => window.__bell!.renderOnce());
      };
      expect(await distance()).toBeGreaterThan(4);
      await cycle();
      await cycle();
      await cycle();
      const seat = await distance();
      expect(seat).toBeGreaterThan(0.8);
      expect(seat).toBeLessThan(2);
      await shot(page, 'mode-cockpit');
      await cycle();
      expect(await distance()).toBeGreaterThan(4);
    }
    const stats = await page.evaluate(() => window.__bell!.stats());
    // The pages of the town are no meshes; there the tiles in memory say that it stands.
    expect(rooms).toBe(0);
    if (mode === 'build') expect(stats.meshes).toBeGreaterThan(50);
    else expect(stats.tiles!.loaded).toBeGreaterThan(5);
    expect(await page.evaluate(() => window.__bell!.errors)).toEqual([]);
    expect(failures).toEqual([]);
    await page.close();
  });
}

test('leaves on dense phone screens keep the canvas opaque', () => checkPhoneCanvas(browser));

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
    const search = page.getByRole('searchbox', { name: 'Пошук у меню' });
    await search.fill('шипи');
    const police = page.locator('#bell-settings-police');
    expect(await police.isVisible()).toBe(true);
    const enabled = await police.isChecked();
    await search.fill('тцк');
    const tck = page.locator('#bell-settings-tck');
    expect(await tck.isVisible()).toBe(true);
    expect(await tck.isChecked()).toBe(false);
    await tck.check();
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem('bell.preferences')!).tck),
    ).toBe(true);
    await tck.uncheck();
    expect(await police.isChecked()).toBe(enabled);
    await page.keyboard.press('Escape');
    expect(await search.inputValue()).toBe('');
    await search.fill('вік героя');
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

test('WebGL 1 reaches driving with the classic shaders', () => checkWebGL1(browser, true));
test('WebGL 1 reaches driving without optional shader extensions', () =>
  checkWebGL1(browser, false));

test('start screen: the cover appears before the menu and retries a failed download', () =>
  checkMenuDownload(browser));

test('a WebGL context lost at 98% returns to a working car', () => checkLostContext(browser));

test('the loading screen catches a rejected startup after the module arrives', () =>
  checkEarlyFailure(browser));

test('the game downloads alongside HUD styles and waits before starting', () =>
  checkHudDownload(browser));

test('the loading screen appears before the game bundle and can retry a failed download', () =>
  checkLoadingScreen(browser, shot));

test('a refused WebGL context offers a retry and a way back to the menu', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('allow-webgl')) return;
      const prototype = HTMLCanvasElement.prototype;
      prototype.getContext = new Proxy(prototype.getContext, {
        apply(target, canvas: HTMLCanvasElement, args) {
          if (canvas.id === 'scene' && /^(experimental-)?webgl2?$/.test(args[0])) return null;
          return Reflect.apply(target, canvas, args);
        },
      });
    });
    await page.goto(`${PREVIEW_URL}/fly?webgpu=0&quality=low&radius=60`);
    const text = await page.locator('#bell-loading [role="alert"]').innerText();
    expect(text).toContain('WebGL');
    expect(text).not.toMatch(/Error|not supported|інтернет/i);
    expect(await page.locator('#bell-load-back').isVisible()).toBe(true);
    await shot(page, 'webgl-failed');
    await page.evaluate(() => sessionStorage.setItem('allow-webgl', '1'));
    await Promise.all([page.waitForEvent('load'), page.locator('#bell-load-retry').click()]);
    await page.waitForFunction(() => window.__bell !== undefined);
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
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

test(
  'Medium draws the rear view only after entering the cockpit',
  async () => {
    await inMode(
      { query: 'drive=1&quality=medium&gov=0&radius=60&touch=0', width: 960, height: 540 },
      page => checkDrivingMirrors(page, shot),
    );
  },
  MOVE_LIMIT_MS,
);

test('settings honour launch parameters until the player chooses a replacement', () =>
  checkLaunchSettings(browser));
test('the friends lobby fits a phone without opening the keyboard', () => checkLobby(browser));
test('settings keyboard, filtered tabs and a narrow phone', () => checkMenuControls(browser));

test(
  'landmarks stay visible through both model changes and the material preview draws',
  () =>
    inMode(
      {
        // Explicit pages on SwiftShader too. The classic renderer has a different fade.
        query: 'city=pages&quality=high&gov=0&frozen=1&debug=swatches&freecam=874,46,466,0,-0.06',
        width: 512,
        height: 288,
      },
      checkLandmark,
    ),
  180_000,
);

test('winter quest follows a live season change, not the calendar alone', async () => {
  const page = await openClient(browser, { query: 'drive=0&date=12-30&season=summer&quality=low' });
  try {
    const card = page.locator('.bell-holiday__card h3.bell-holiday__name');
    const chip = page.locator('#bell-holiday');
    const select = (value: string) =>
      page
        .locator(`#bell-settings-season [data-value="${value}"]`)
        .evaluate(node => (node as HTMLButtonElement).click());
    await page.waitForSelector('#bell-loading', { state: 'detached' });
    expect(await card.count()).toBe(0);
    expect(await chip.isHidden()).toBeTrue();
    await select('winter');
    await chip.waitFor({ state: 'visible' });
    expect(await card.textContent()).toBe('Сніг і лід');
    await select('summer');
    expect(await card.count()).toBe(0);
    expect(await chip.isHidden()).toBeTrue();
    expect(await page.locator('#bell-holiday-greeting').isHidden()).toBeTrue();
  } finally {
    await page.close();
  }
}, 120_000);
