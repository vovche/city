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
  await page.keyboard.press('Digit7');
  await page.locator('#bell-emotes').waitFor({ state: 'hidden' });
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
  expect(await page.evaluate(() => window.__bell!.errors)).toEqual([]);
});
