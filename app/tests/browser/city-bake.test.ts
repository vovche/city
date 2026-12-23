// The package files and loopback service are in memory. This test runs without cached
// Okhtyrka data, Blender, the dev server or a player's real edits file.
import { expect, test } from 'bun:test';
import { createHash, randomUUID } from 'node:crypto';
import type { Fault } from '../fixtures/city-bake';
import { launchChrome } from '../../tools/shots';

const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const drive = {
  spawn: { x: 560, z: 560, yaw: 0 },
  terrain: {
    x0: 0,
    z0: 0,
    cell: 1200,
    n: 1,
    heights: [
      [0, 0],
      [0, 0],
    ],
  },
  buildings: [
    [550, 550, 560, 550, 560, 560, 550, 560, 0, 6],
    [690, 690, 700, 690, 700, 700, 690, 700, 0, 8],
  ],
  roads: [],
  roadIds: [],
};
const moved = JSON.stringify({
  ...drive,
  buildings: [drive.buildings[1], [551, 550, 561, 550, 561, 560, 551, 560, 0, 6]],
});
const world = JSON.stringify({ buildingIds: ['osm/2', 'osm/1'], doors: [], spawn: drive.spawn });
const manifest = {
  format: 1,
  world: 'test',
  spawn: '4_4',
  tileSize: 920,
  chunks: [{ id: '4_4', glb: 'new.glb', bytes: 1, triangles: 1, centre: [560, 560] }],
};
const crossings = {
  format: 'bell-okhtyrka-crossings',
  version: 1,
  rails: [
    {
      id: 'a',
      points: [
        [0, 0, 0],
        [1, 0, 1],
      ],
    },
  ],
  crossings: [],
};
const height = {
  format: 1,
  image: 'height.png',
  size: 2,
  x0: 0,
  z0: 0,
  width: 1200,
  depth: 1200,
  heightScale: 50,
  groundMin: 0,
  groundRange: 20,
};
const html =
  '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/test.css"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas id="scene"></canvas><script type="module" src="/test.js"></script>';

test('B5 keeps the same working editor across failed stages, commit, cancellation and rollback', async () => {
  const bundle = await Bun.build({
    entrypoints: [import.meta.dirname + '/../fixtures/city-bake.ts'],
    target: 'browser',
    format: 'esm',
    minify: true,
    // Vite's optional tiny-world imports aren't used by the in-memory city.
    external: ['*tiny-world.glb?url&no-inline', '*tiny-world.json?raw'],
  });
  if (!bundle.success) throw new AggregateError(bundle.logs, 'Bake browser fixture');
  const js = await bundle.outputs.find(file => file.path.endsWith('.js'))!.text();
  const css = await bundle.outputs.find(file => file.path.endsWith('.css'))!.text();
  const browser = await launchChrome();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(15000);
    const errors: string[] = [];
    page.on('pageerror', e => {
      errors.push(e.message);
      console.error(e);
    });
    const events: string[] = [];
    let edits = '',
      id = '',
      pending = false,
      brokenTracks = false;
    let png: Buffer;
    await page.route('**/*', async route => {
      const request = route.request(),
        path = new URL(request.url()).pathname;
      const json = (data: unknown) => route.fulfill({ json: data });
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: html });
      if (path === '/test.js') return route.fulfill({ contentType: 'text/javascript', body: js });
      if (path === '/test.css') return route.fulfill({ contentType: 'text/css', body: css });
      if (path === '/drive.json') return json(drive);
      if (path === '/__bell-dev/bake') {
        const body = request.postDataJSON();
        edits = body.edits;
        id = randomUUID();
        events.push(body.deferActivation ? 'stage' : 'direct');
        return json({
          id,
          scope: 'full',
          editsSha256: sha(edits),
          phase: 'data',
          status: pending ? 'running' : 'ready',
        });
      }
      if (path.endsWith('/activate')) {
        events.push('activate');
        return json({ active: request.postDataJSON().editsSha256 === sha(edits) });
      }
      if (path.endsWith('/' + id) && request.method() === 'DELETE') {
        events.push('cancel');
        return json({});
      }
      if (path.endsWith('/' + id))
        return json({
          id,
          scope: 'full',
          editsSha256: sha(edits),
          phase: 'data',
          status: 'running',
        });
      if (path.endsWith('/heightfield.json')) return json(height);
      if (path.endsWith('/height.png'))
        return route.fulfill({ contentType: 'image/png', body: png });
      if (path.endsWith('/crossings.json')) return json(brokenTracks ? {} : crossings);
      if (path.endsWith('/world.json')) return json(JSON.parse(world));
      if (path.endsWith('/chunks.json')) return json(manifest);
      if (path.endsWith('/drive.json')) return json(JSON.parse(moved));
      if (path.endsWith('/okhtyrka/edits.applied.json'))
        return route.fulfill({ contentType: 'application/json', body: edits });
      if (path.endsWith('/revision.json'))
        return json({
          version: 1,
          editsSha256: sha(edits),
          worldSha256: sha(world),
          driveSha256: sha(moved),
          tiles: { '4_4': sha('new') },
        });
      return route.fulfill({ status: 404 });
    });
    await page.goto('http://127.0.0.1');
    await page.locator('body[data-ready="1"]').waitFor();
    png = Buffer.from(
      await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 2;
        return canvas.toDataURL().split(',')[1]!;
      }),
      'base64',
    );
    const read = () => page.evaluate(() => window.bakeTest.read());
    const fault = (value: Fault) => page.evaluate(value => window.bakeTest.fault(value), value);
    const button = (name: string) => page.locator('[data-bake="' + name + '"]');
    const run = async (name = 'full') => {
      await button(name).click();
      await page.locator('[data-bake=full]:enabled').waitFor();
    };
    await page.keyboard.press('ArrowRight');
    await button('open').click();
    const first = await read();
    expect(first).toMatchObject({
      initial: true,
      published: 0,
      dirty: true,
      selection: 0,
      meshes: ['tile:/base.glb'],
      hud: 1,
      body: true,
    });
    for (const failed of ['mesh', 'surface', 'editor'] as const) {
      await fault(failed);
      await run();
      expect(await read()).toEqual(first);
      expect(events.at(-1)).toBe('stage');
      expect(await page.locator('.bell-bake__status').textContent()).toContain('fault:' + failed);
    }
    await fault('decoration');
    await run();
    const changed = await read();
    expect(changed).toMatchObject({
      initial: false,
      published: 1,
      tracks: true,
      body: true,
      hud: 1,
      hash: sha(world).slice(0, 16),
      store: sha(world).slice(0, 16),
      bytes: first.bytes,
      selection: 1,
      hidden: [{ kind: 'building', index: 0 }],
      slice: 24,
      view: 'blueprint',
    });
    expect(changed.meshes).toEqual(['tile:/__bell-dev/bake/' + id + '/okhtyrka/new.glb']);
    expect(events.filter(e => e === 'activate')).toHaveLength(1);
    expect(await button('accept').isVisible()).toBe(true);

    await page.keyboard.press('Control+z');
    await button('accept').waitFor({ state: 'hidden' });
    await page.keyboard.press('Control+y');
    await button('accept').waitFor();
    expect(await page.locator('.bell-bake__status').textContent()).toBe('Карта відповідає сесії.');
    await fault('none');
    brokenTracks = true;
    await run();
    expect(await read()).toEqual(changed);
    expect(await button('accept').isVisible()).toBe(true);
    expect(events.at(-1)).toBe('stage');
    brokenTracks = false;
    pending = true;
    await button('full').click();
    await button('cancel').waitFor();
    await page.keyboard.press('ArrowRight');
    await page.locator('[data-bake=full]:enabled').waitFor();
    expect(events.at(-1)).toBe('cancel');
    expect(await button('accept').isVisible()).toBe(false);
    await page.keyboard.press('Control+z');
    await button('accept').waitFor();
    expect((await read()).bytes).toBe(first.bytes);
    expect(await page.locator('.bell-bake__status').textContent()).toBe('Карта відповідає сесії.');
    // The billboards are appended after the dock. On narrow screens their text
    // can cover the rollback button, even though they don't intercept clicks.
    await page.setViewportSize({ width: 392, height: 820 });
    expect(
      await page.evaluate(() => {
        const layer = (selector: string) =>
          Number(getComputedStyle(document.querySelector(selector)!).zIndex);
        return layer('.bell-edit-label') < layer('.bell-edit');
      }),
    ).toBe(true);
    await run('rollback');
    expect(await read()).toMatchObject({ ...first, initial: false, published: 2, tracks: true });
    expect(events.filter(e => e === 'activate')).toHaveLength(1);
    expect(events).not.toContain('direct');
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 120000);
