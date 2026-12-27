// Moves of the player in the real game: the panel, a car taken from its driver, and a jump.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Browser, Page } from 'playwright-core';
import { buildClient, launchChrome, openClient, startPreview } from '../../tools/shots';

let browser: Browser;
let page: Page;
let stop: (() => void) | undefined;

beforeAll(async () => {
  if (process.env.BELL_SKIP_BUILD !== '1') await buildClient();
  stop = await startPreview();
  browser = await launchChrome();
  page = await openClient(browser, {
    query: 'quality=low&radius=60&drive=0&camera=third',
    width: 480,
    height: 320,
  });
});
afterAll(async () => {
  await browser?.close();
  stop?.();
});

const acting = (): Promise<string | null> => page.evaluate(() => window.__bell!.player.acting());

test('E and a digit show a move, and the first step ends it', async () => {
  await page.keyboard.press('KeyE');
  await page.locator('#bell-emotes').waitFor();
  expect(await page.locator('.bell-emotes__item--warn').count()).toBe(0);
  expect(await page.locator('.bell-hud__top').isVisible()).toBe(false);
  const close = await page.locator('.bell-emotes__close').boundingBox();
  expect(close?.y).toBeGreaterThanOrEqual(0);
  await page.keyboard.press('Digit7');
  await page.locator('#bell-emotes').waitFor({ state: 'hidden' });
  expect(await page.locator('.bell-hud__top').isVisible()).toBe(true);
  await page.waitForFunction(() => window.__bell!.player.acting() === 'dance_salsa');
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => window.__bell!.player.acting() === null);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyE');
  await page.keyboard.press('Escape');
  await page.locator('#bell-emotes').waitFor({ state: 'hidden' });
  expect(await acting()).toBeNull();
});

test('a car from the traffic is taken in a scene and driven afterwards', async () => {
  // Beside a car that drives by, until one is in reach.
  await page.waitForFunction(() => {
    const { city, player } = window.__bell!;
    const state = city!();
    if (state.candidate?.source === 'traffic') return true;
    const car = state.traffic.find(({ model, active }) => active && model === 'samara');
    if (!car) return false;
    const { x, y, z, yaw } = car;
    player.teleport(x - 1.9 * Math.cos(yaw), y, z + 1.9 * Math.sin(yaw), yaw);
    return false;
  });
  await page.keyboard.press('KeyG');
  await page.waitForFunction(() => window.__bell!.player.staged());
  await page.waitForFunction(() => window.__bell!.city!().mode === 'driving');
  const { driven, parked } = await page.evaluate(() => window.__bell!.city!());
  expect(driven?.source).toBe('traffic');
  // Only the town's Cybertruck waits by the spawn (app/cybertruck.ts).
  expect(parked.map(car => car.kind)).toEqual(['van']);
  // The pages renderer restarts for a new quality level. Despite drive=0
  // in the address, this driver should keep the car and the wanted level.
  if (await page.evaluate(() => '__city' in window)) {
    const heat = await page.evaluate(() => window.__bell!.law()!.heat);
    expect(heat).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await page.locator('#bell-tab-game').click();
    await page.locator('#bell-settings-camera [data-value=first]').click();
    await page.locator('#bell-tab-graphics').click();
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
      page.locator('#bell-settings-quality [data-value=medium]').click(),
    ]);
    await page.waitForFunction(() => window.__bell?.city?.().mode === 'driving');
    const resumed = await page.evaluate(() => {
      const bell = window.__bell!;
      return { driven: bell.city!().driven, quality: bell.quality.get(), heat: bell.law()!.heat };
    });
    expect(resumed.quality).toBe('medium');
    expect(resumed.driven).toEqual(driven);
    expect(resumed.heat).toBeGreaterThan(0);
    const query = new URL(page.url()).searchParams;
    expect(query.get('radius')).toBe('60');
    expect(query.has('quality')).toBe(false);
    expect(query.has('camera')).toBe(false);
    await page.keyboard.press('Escape');
    for (const [setting, value] of [
      ['quality', 'medium'],
      ['camera', 'first'],
    ] as const) {
      const current = page.locator(`#bell-settings-${setting} [aria-pressed=true]`);
      expect(await current.getAttribute('data-value')).toBe(value);
    }
  }
  expect(await page.evaluate(() => window.__bell!.errors)).toEqual([]);
});

test('the city observes the Kyiv minute even with the accelerator held in Auto', async () => {
  const nine = Date.parse('2026-07-15T06:00:00Z');
  const context = await browser.newContext({
    timezoneId: 'America/Los_Angeles',
    viewport: { width: 960, height: 600 },
  });
  try {
    await context.clock.setFixedTime(nine - 60_000);
    const drive = await openClient(context, { query: 'quality=low&radius=95&time=auto&drive=1' });
    await drive.evaluate(() => window.__bell!.worldComplete);
    await drive.waitForFunction(() => window.__bell!.city!().pedestrians?.count);
    await drive.keyboard.down('KeyW');
    await drive.waitForFunction(() => window.__bell!.drive!.pose().speed > 1);
    const bar = drive.locator('.bell-remembrance');
    expect(await bar.count()).toBe(0);
    const positions = () =>
      drive.evaluate(() => {
        const bell = window.__bell!;
        const { traffic, pedestrians } = bell.city!();
        return {
          player: bell.drive!.pose(),
          cars: traffic.filter(car => car.active),
          people: pedestrians!.slots.map(p => [p.id, p.x, p.z, p.yaw]),
          trains: bell.crossings?.state().trains.map(train => train.arc),
        };
      });
    await context.clock.setFixedTime(nine);
    await bar.getByText('1:00').waitFor();
    const stopped = await positions();
    expect(stopped.player.speed).toBe(0);
    expect(stopped.people.length).toBeGreaterThan(0);
    expect(stopped.cars.length).toBeGreaterThan(0);
    expect(stopped.cars.every(car => car.speed === 0)).toBeTrue();
    await context.clock.setFixedTime(nine + 59_000);
    await bar.getByText('0:01').waitFor();
    expect(await positions()).toEqual(stopped);
    expect(await drive.evaluate(() => window.__bell!.audio.played.at(-1)?.sound)).toBe('metronome');
    await context.clock.setFixedTime(nine + 60_000);
    await bar.waitFor({ state: 'detached' });
    await drive.waitForFunction(() => window.__bell!.drive!.pose().speed > 1);
    await drive.keyboard.up('KeyW');
    await drive.waitForFunction(() =>
      window.__bell!.city!().traffic.some(car => car.active && (car.speed ?? 0) > 0),
    );
    expect((await positions()).people).not.toEqual(stopped.people);
    expect(await drive.evaluate(() => window.__bell!.errors)).toEqual([]);
  } finally {
    await context.close();
  }
});

test('three stars send armoured vehicles, four add a tank and helicopter, surrender cancels fire', async () => {
  const drive = await openClient(browser, {
    query: 'quality=low&radius=90&audio=0&weather=clear&time=day',
    width: 960,
    height: 600,
  });
  try {
    await drive.waitForFunction(() => window.__bell?.city?.().mode === 'driving');
    await drive.evaluate(() => window.__bell!.worldComplete);
    await drive.evaluate(() => {
      const bell = window.__bell!;
      // A long straight in town, away from junctions.
      bell.drive!.place(305.96, 253.62, -1.6004);
      bell.offend('hitOfficer');
    });
    await drive.waitForFunction(() => window.__bell!.law()?.stars === 2);
    expect(await drive.evaluate(() => window.__bell!.law()!.army)).toBeNull();
    await drive.waitForFunction(() => window.__bell!.law()?.cars.length === 1);
    expect(await drive.evaluate(() => Math.abs(window.__bell!.drive!.pose().speed))).toBeLessThan(
      0.1,
    );
    await drive.evaluate(() => window.__bell!.offend('hitOfficer'));
    await drive.keyboard.down('KeyW');
    await drive.waitForFunction(() => window.__bell!.drive!.pose().speed > 4);
    await drive.keyboard.up('KeyW');
    await drive.waitForFunction(() => !!window.__bell!.law()?.army?.shot);
    const before = await drive.evaluate(() => {
      const bell = window.__bell!;
      const army = bell.law()!.army!;
      return [
        !!army.carrier,
        !!army.escort,
        !!army.tank,
        !!army.helicopter,
        army.shot?.unit,
        bell.drive!.pose().speed > 1,
      ];
    });
    expect(before).toEqual([
      true,
      true,
      false,
      false,
      expect.stringMatching(/^(carrier|escort)$/),
      true,
    ]);
    await drive.evaluate(() => window.__bell!.offend('hitOfficer'));
    await drive.waitForFunction(() => !!window.__bell!.law()?.army?.tank);
    expect(await drive.evaluate(() => window.__bell!.law()?.army?.helicopter?.searching)).toBe(
      true,
    );
    await drive.keyboard.press('KeyY');
    await drive.waitForFunction(() => {
      const bell = window.__bell!;
      return Math.abs(bell.drive!.pose().speed) < 0.1 && bell.law()?.army?.shot === null;
    });
    expect(await drive.locator('#bell-surrender button').textContent()).toContain('Продовжити рух');
    await drive.evaluate(() => window.__bell!.arrest());
    await drive.waitForFunction(() => window.__bell!.law()?.army === null);
    expect(
      await drive.evaluate(() =>
        window.__bell!.zpScene.meshes.some(m => m.name.startsWith('army/')),
      ),
    ).toBe(false);
    expect(await drive.evaluate(() => window.__bell!.errors)).toEqual([]);
  } finally {
    await drive.close();
  }
});
