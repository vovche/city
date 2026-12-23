// Chrome regressions for real inputs, viewport changes and the B1 package boundary.
// An in-memory bundle and intercepted package files keep the test independent of public/okhtyrka.
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import type { Browser, Page } from 'playwright-core';
import type { Scene } from '@babylonjs/core/scene';
import type { BuildApi } from '../../src/build/editor-types';
import type { ZoneEdit } from '../../src/build/plan';
import { SAVE_PASSWORD } from '../../src/build/file-controller';
import { launchChrome } from '../../tools/shots';

interface BrowserFixture {
  cityFixture: { api: BuildApi; scene: Scene };
}
const root = 'http://city.test';
const html = `<!doctype html><meta charset="UTF-8"><link rel="stylesheet" href="/test.css">
  <style>html,body,#scene{margin:0;width:100%;height:100%;display:block;overflow:hidden}</style>
  <span class="bell-place">Вулиця гравця</span><canvas id="scene"></canvas><script type="module" src="/test.js"></script>`;
const drive = {
  spawn: { x: 560, z: 560, yaw: 0 },
  terrain: {
    x0: 0,
    z0: 0,
    cell: 600,
    n: 2,
    heights: [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
  },
  buildings: [
    [695, 695, 705, 695, 705, 705, 695, 705, 0, 6],
    [795, 795, 805, 795, 805, 805, 795, 805, 0, 8],
  ],
  roads: [
    [
      'residential',
      [
        [200, 450],
        [300, 450],
      ],
    ],
  ],
  roadIds: ['osm/3'],
};
const park = {
  format: 'bell-okhtyrka.edits',
  version: 2,
  base: { worldHash: 'old' },
  zones: [
    {
      id: 'z/1',
      kind: 'park',
      poly: [
        [530, 530],
        [610, 530],
        [610, 590],
        [530, 590],
      ],
    },
  ] satisfies ZoneEdit[],
};
let browser: Browser, page: Page, js: string, css: string;
const errors: string[] = [];
beforeAll(async () => {
  const bundle = await Bun.build({
    entrypoints: [import.meta.dirname + '/../fixtures/city-builder.ts'],
    target: 'browser',
    format: 'esm',
    minify: true,
  });
  if (!bundle.success) throw new AggregateError(bundle.logs, 'Editor fixture build');
  js = await bundle.outputs.find(out => out.path.endsWith('.js'))!.text();
  css = await bundle.outputs.find(out => out.path.endsWith('.css'))!.text();
  browser = await launchChrome();
});
afterEach(async () => {
  await page?.close();
  expect(errors.splice(0)).toEqual([]);
});
afterAll(async () => {
  await browser?.close();
});

async function open(applied?: unknown, address = '/build') {
  page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true });
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().resourceType() === 'document')
      return route.fulfill({ contentType: 'text/html', body: html });
    if (path === '/test.js') return route.fulfill({ contentType: 'text/javascript', body: js });
    if (path === '/test.css') return route.fulfill({ contentType: 'text/css', body: css });
    if (path === '/drive.json') return route.fulfill({ json: drive });
    if (path === '/edits.applied.json' && applied !== undefined)
      return route.fulfill({ json: applied });
    return route.fulfill({ status: 404 });
  });
  await page.goto(root + address);
  await page.locator('body[data-ready="1"]').waitFor();
}
const session = () =>
  page.evaluate(() => (window as unknown as BrowserFixture).cityFixture.api.session());
const zoneInk = () =>
  page.evaluate(
    () =>
      (window as unknown as BrowserFixture).cityFixture.scene
        .getMeshByName('edit/plan-zones')
        ?.isEnabled() ?? false,
  );
const primary = () => page.locator('.bell-plan__actions .bell-plan__primary:visible');
const optionsOpen = () =>
  page.locator('.bell-plan__options:visible').evaluate(n => (n as HTMLDetailsElement).open);
const readyToFinish = async () => {
  await page.locator('.bell-plan__actions button[title=Enter]:visible:enabled').waitFor();
};

// This is a pre-v2 file. Its bytes do not come from the current serializer.
const legacy = {
  format: 'bell-okhtyrka.edits',
  version: 1,
  base: { worldHash: 'local' },
  buildings: [{ id: 'osm/1', dx: 3, roof: 'roof_green' }],
  added: [],
  fences: [
    {
      id: 'f/1',
      pts: [
        [250, 160],
        [270, 160],
      ],
      type: 'fence_wood',
      height: 1.3,
    },
  ],
  trees: [{ id: 't/1', op: 'add', x: 250, z: 170, kind: 'oak' }],
};
const legacyBytes = JSON.stringify(legacy, null, 1) + '\n';

for (const address of ['/build', '/build/']) {
  test(
    'B6 ' + address + ' opens the shared builder and preserves a v1 download byte for byte',
    async () => {
      await open(undefined, address);
      for (const selector of [
        '.bell-edit',
        '.bell-build-bar',
        '.bell-build-stats',
        '[data-file=open]',
      ])
        expect(await page.locator(selector).count()).toBe(1);
      expect(await page.locator('.bell-build-cat:enabled:not([aria-disabled=true])').count()).toBe(
        6,
      );
      const choosing = page.waitForEvent('filechooser');
      await page.locator('[data-file=open]').click();
      await (
        await choosing
      ).setFiles({
        name: 'archive.edits',
        mimeType: 'application/json',
        buffer: Buffer.from(legacyBytes),
      });
      await page.waitForFunction(
        bytes => (window as unknown as BrowserFixture).cityFixture.api.sessionText() === bytes,
        legacyBytes,
      );
      await page.keyboard.press('4');
      await page.mouse.click(740, 460);
      expect((await session())?.trees).toHaveLength(2);
      await page.keyboard.press('Control+z');
      expect((await session())?.trees).toHaveLength(1);
      await page.locator('[data-file=redo]').click();
      expect((await session())?.trees).toHaveLength(2);
      await page.locator('[data-file=undo]').click();
      await page.keyboard.press('Control+s');
      const review = page.getByRole('dialog', { name: 'Збереження сесії' });
      await review.waitFor();
      await review.locator('input[type=password]').fill(SAVE_PASSWORD);
      const saving = page.waitForEvent('download');
      await page.keyboard.press('Enter');
      const download = await saving;
      expect(download.suggestedFilename()).toBe('okhtyrka.edits');
      expect(await Bun.file(await download.path()).text()).toBe(legacyBytes);
      await review.waitFor({ state: 'hidden' });
    },
  );
}

test('B4 view tools on an old package give a warning without changing the session', async () => {
  await open();
  const before = await session();
  const toggle = (id: string) => page.locator('[data-analysis="' + id + '"]');
  await toggle('budget').click();
  await page.locator('.bell-budget__alert:visible').waitFor();
  expect(await page.locator('.bell-budget').getAttribute('data-state')).toBe('stale');
  await toggle('issues').click();
  await toggle('traffic').click();
  await page.waitForFunction(
    () =>
      !!(window as unknown as BrowserFixture).cityFixture.scene
        .getMeshByName('edit/traffic')
        ?.isEnabled(),
  );
  await toggle('traffic').click();
  expect(
    await page.evaluate(() =>
      (window as unknown as BrowserFixture).cityFixture.scene
        .getMeshByName('edit/traffic')
        ?.isEnabled(),
    ),
  ).toBe(false);
  expect(await session()).toEqual(before);
});

describe('B2 city editor in Chrome', () => {
  test('typing a street name then clicking the map returns Enter to the road tool', async () => {
    await open();
    expect(await page.locator('.bell-place').isVisible()).toBe(false);
    await page.locator('[data-category=roads]').click();
    await primary().click();
    await page.locator('.bell-plan input[type=text]').fill('Липова алея');
    await page.mouse.click(570, 390);
    await page.mouse.click(810, 420);
    await readyToFinish();
    await page.keyboard.press('Enter');
    expect((await session())?.roads?.[0]?.name).toBe('Липова алея');
    await page.keyboard.press('Control+z');
    expect((await session())?.roads).toBeUndefined();
    await page.keyboard.press('Control+Shift+z');
    expect((await session())?.roads).toHaveLength(1);
  });

  test('desktop to portrait leaves room for two map taps and a visible finish button', async () => {
    await open();
    await page.locator('[data-category=roads]').tap();
    expect(await optionsOpen()).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.bell-plan__options:not([open]):visible').waitFor();
    await primary().tap();
    for (const [x, y] of [
      [125, 355],
      [267, 402],
    ] as const) {
      expect(
        await page.evaluate(([a, b]) => document.elementFromPoint(a, b)?.id, [x, y] as const),
      ).toBe('scene');
      await page.touchscreen.tap(x, y);
    }
    await readyToFinish();
    await primary().tap();
    expect((await session())?.roads?.[0]?.pts).toHaveLength(2);
    for (const [width, height] of [
      [320, 680],
      [390, 844],
      [844, 390],
      [1280, 720],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page
        .locator(
          width > 900
            ? '.bell-plan__options[open]:visible'
            : '.bell-plan__options:not([open]):visible',
        )
        .waitFor();
      const problems = await page.evaluate(() => {
        const selectors = [
          '.bell-edit',
          '.bell-plan',
          '.bell-build-stats',
          '.bell-build-bar',
          '.bell-minimap',
        ];
        const rects = selectors
          .map(s => document.querySelector<HTMLElement>(s)!)
          .filter(n => n.offsetWidth > 0);
        return rects
          .filter((node, i) => {
            const a = node.getBoundingClientRect();
            if (
              a.left < 0 ||
              a.right > innerWidth + 1 ||
              a.top < 0 ||
              a.bottom > innerHeight + 1 ||
              node.scrollWidth > node.clientWidth + 2
            )
              return true;
            return rects.slice(i + 1).some(other => {
              const b = other.getBoundingClientRect();
              return (
                a.left < b.right - 1 &&
                a.right > b.left + 1 &&
                a.top < b.bottom - 1 &&
                a.bottom > b.top + 1
              );
            });
          })
          .map(n => n.className);
      });
      expect(problems).toEqual([]);
    }
  });

  test('an applied zone is in the file and only its new edit gets blueprint ink', async () => {
    await open(park);
    expect((await session())?.zones).toEqual(park.zones);
    expect(await zoneInk()).toBe(false);
    await page.locator('[data-category=zones]').click();
    await page.mouse.click(720, 450);
    await page.locator('.bell-plan__remove:visible').waitFor();
    await page.locator('[data-zone=square]').click();
    await page.locator('.bell-edit__locate:visible').waitFor();
    expect(await zoneInk()).toBe(true);
    expect((await session())?.zones?.[0]?.kind).toBe('square');
    await page.keyboard.press('Control+z');
    await page.locator('.bell-edit__locate').waitFor({ state: 'hidden' });
    expect(await zoneInk()).toBe(false);
    expect((await session())?.zones).toEqual(park.zones);
  });

  test('a malformed applied file closes editing without breaking the HUD callbacks', async () => {
    await open({ ...park, zones: [{ id: 'z/1' }] });
    expect(await page.locator('.bell-edit__problem').innerText()).toContain('edits.applied.json');
    expect(await page.locator('[data-file=save]').isDisabled()).toBe(true);
    expect(await page.locator('[data-view=urban]').isDisabled()).toBe(true);
    await page.locator('.bell-edit__bookmark').first().click();
    expect(await session()).toBeNull();
  });

  test('saving a changed session asks for password 1986 and rejects a wrong one', async () => {
    await open();
    await page.locator('[data-category=roads]').click();
    await primary().click();
    await page.mouse.click(570, 390);
    await page.mouse.click(810, 420);
    await readyToFinish();
    await page.keyboard.press('Enter');
    await page.locator('[data-file=save]').click();
    await page.locator('.bell-edit__review').waitFor({ state: 'visible' });
    expect(
      await page.locator('#bell-edit-password').evaluate(node => document.activeElement === node),
    ).toBe(true);

    const confirm = page.locator('.bell-edit__primary');
    await page.locator('#bell-edit-password').fill('0000');
    const wrongDownload = page.waitForEvent('download', { timeout: 500 }).then(
      () => true,
      () => false,
    );
    await confirm.click();
    expect(await wrongDownload).toBe(false);
    expect(await page.locator('.bell-edit__password-error').isVisible()).toBe(true);
    expect(
      await page.evaluate(
        () => (window as unknown as BrowserFixture).cityFixture.api.stats()?.saved,
      ),
    ).toBe(false);
    expect(await page.locator('.bell-edit__review').isVisible()).toBe(true);

    await page.locator('#bell-edit-password').fill('1986');
    const downloadPromise = page.waitForEvent('download');
    await page.keyboard.press('Enter');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('okhtyrka.edits');
    await page.locator('.bell-edit__review').waitFor({ state: 'hidden' });
    expect(
      await page.evaluate(
        () => (window as unknown as BrowserFixture).cityFixture.api.stats()?.saved,
      ),
    ).toBe(true);
  });
});

describe('B3 building and nature tools in Chrome', () => {
  test('set a private frontage, draw on the canvas, demolish the parcel and undo', async () => {
    await open();
    await page.locator('[data-category=zones]').click();
    await page.locator('[data-zone=private]').click();
    await page.getByRole('slider', { name: 'Крок ділянок' }).press('End');
    await page.getByRole('slider', { name: 'Двосхилі дахи' }).press('Home');
    await page.mouse.move(570, 363);
    await page.mouse.down();
    await page.mouse.move(790, 487, { steps: 6 });
    await page.mouse.up();
    const before = await session();
    expect(before?.zones?.[0]).toMatchObject({ kind: 'private', plot: 30, gableShare: 0 });
    await page.locator('[data-category=bulldozer]').click();
    await page.mouse.click(682, 425);
    expect((await session())?.zones).toBeUndefined();
    await page.keyboard.press('Control+z');
    expect(await session()).toEqual(before);
  });
  test('place a preset, sample it with Alt, then choose another without editing it', async () => {
    await open();
    await page.locator('[data-category=buildings]').click();
    await page.locator('[data-tool=building]').click();
    const project = page.locator('[data-project=nine]');
    await project.click();
    expect(await page.locator('.bell-projects__more').isVisible()).toBe(false);
    await page.mouse.click(640, 440);
    const before = await session();
    expect(before?.added[0]).toMatchObject({ length: 66, levels: 9 });
    await page.locator('[data-project=shop]').click();
    await page.keyboard.down('Alt');
    await page.mouse.click(640, 440);
    await page.keyboard.up('Alt');
    await page.locator('[data-project=nine][aria-pressed=true]').waitFor();
    expect(await session()).toEqual(before);
    await page.locator('[data-project=house]').click();
    await page.mouse.click(793, 440);
    expect((await session())?.added[1]?.levels).toBe(1);
    await page.locator('[data-tool=select]').click();
    const description = page.locator('.bell-props .bell-edit__selected');
    await page.mouse.click(793, 440);
    await description.filter({ hasText: 'edit/2' }).waitFor();
    expect(await description.innerText()).toEndWith(' · 1 поверх');
    await page.mouse.click(640, 440);
    await description.filter({ hasText: 'edit/1' }).waitFor();
    expect(await description.innerText()).toEndWith(' · 9 поверхів');
    await page.keyboard.press('Control+z');
    expect(await session()).toEqual(before);
  });
  test('one brush stroke, undo, redo and a touch clearing in portrait', async () => {
    await open();
    await page.locator('[data-category=nature]').click();
    await page.locator('[data-tool=brush]').click();
    await page.locator('.bell-nature select').selectOption('birch');
    await page.mouse.move(520, 385);
    await page.mouse.down();
    await page.mouse.move(865, 395, { steps: 12 });
    await page.mouse.up();
    const batch = (await session())?.treeAreas ?? [];
    expect(batch.length).toBeGreaterThan(1);
    expect(batch.every(t => t.op === 'scatter' && t.kind === 'birch')).toBe(true);
    await page.keyboard.press('Control+z');
    expect((await session())?.treeAreas).toBeUndefined();
    await page.keyboard.press('Control+Shift+z');
    expect((await session())?.treeAreas).toEqual(batch);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-tool=clear]').tap();
    for (const [x, y] of [
      [112, 343],
      [231, 316],
      [264, 410],
      [118, 415],
    ] as const) {
      expect(
        await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, [x, y] as const),
      ).toBe('scene');
      await page.touchscreen.tap(x, y);
    }
    await page.locator('.bell-nature [title="Enter"]:enabled').tap();
    const areas = (await session())?.treeAreas;
    expect(areas).toHaveLength(batch.length + 1);
    expect(areas?.at(-1)?.op).toBe('clear');
  });
});

test('choosing a project in portrait leaves the centre of the map usable for placement', async () => {
  await open();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-category=buildings]').tap();
  await page.locator('[data-tool=building]').tap();
  await page.locator('[data-project=duplex]').tap();
  const centre = () =>
    page.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.id);
  expect(await centre()).toBe('scene');
  const settings = page.locator('.bell-projects__more');
  await settings.tap();
  expect(await settings.getAttribute('aria-expanded')).toBe('true');
  await settings.tap();
  expect(await centre()).toBe('scene');
  await page.touchscreen.tap(195, 422);
  expect((await session())?.added.at(-1)?.levels).toBe(2);
});
