import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import {
  beginTrial,
  endTrial,
  pageProblem,
  refusedPages,
  refusePages,
  softwareProblem,
} from '../../src/app/page-support';
import { parseParams, wantsPages } from '../../src/app/params';
import {
  keepResume,
  mayRestart,
  takeResume,
  type PageStorage,
  type Resume,
} from '../../src/app/resume';
import { createRestart, followLostContext, placeOf } from '../../src/app/restart';

function memory(): NonNullable<PageStorage> {
  const values = new Map<string, string>();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: key => void values.delete(key),
  };
}
const PLACE: Resume = {
  at: 1000,
  reason: 'test',
  kind: 'car',
  x: 5,
  z: -7,
  yaw: 1.5,
  pose: null,
  quality: 'low',
};

describe('resume', () => {
  test('a loss while the first car loads keeps the original trip', () => {
    const s = {
      startingInCar: true,
      walk: true,
      walker: { get: () => ({ x: 1, z: 2, yaw: 0 }), aloft: () => false },
      resume: null,
    } as unknown as Parameters<typeof placeOf>[0];
    expect(placeOf(s)).toBeNull();
    s.resume = PLACE;
    expect(placeOf(s)).toEqual(PLACE);
    s.startingInCar = false;
    expect(placeOf(s)).toMatchObject({ kind: 'foot', x: 1, z: 2 });
  });
  test('the place counts once', () => {
    const storage = memory();
    expect(keepResume(storage, PLACE)).toBe(true);
    expect(takeResume(storage, 2000)).toEqual(PLACE);
    expect(takeResume(storage, 2000)).toBeNull();
  });
  test('an old place and junk are forgotten', () => {
    const storage = memory();
    keepResume(storage, PLACE);
    expect(takeResume(storage, 1000 + 31 * 60_000)).toBeNull();
    storage.setItem('bell.resume', '{"at":1,"x":"a"}');
    expect(takeResume(storage, 2)).toBeNull();
    storage.setItem('bell.resume', 'no json');
    expect(takeResume(storage, 2)).toBeNull();
  });
  test('the place of a sleeping tab counts only when the browser threw the tab away', () => {
    const storage = memory();
    keepResume(storage, { ...PLACE, asleep: true });
    expect(takeResume(storage, 2000)).toBeNull();
    keepResume(storage, { ...PLACE, asleep: true });
    expect(takeResume(storage, 2000, true)).toMatchObject({ x: 5, z: -7 });
  });
  test('the flying camera keeps its pose', () => {
    const storage = memory();
    const pose = { x: 1, y: 200, z: 3, yaw: 0, pitch: -0.4 };
    keepResume(storage, { ...PLACE, kind: 'air', pose });
    expect(takeResume(storage, 2000)!.pose).toEqual(pose);
  });
  test('starting again stops when it does not help', () => {
    const storage = memory();
    expect([1, 2, 3, 4].map(minute => mayRestart(storage, minute * 1000))).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(mayRestart(storage, 10 * 60_000)).toBe(true);
    expect(mayRestart(null)).toBe(false);
  });
});

describe('choice of the renderer', () => {
  const engine = (over: object = {}, limit = 1 << 20) =>
    ({
      webGLVersion: 2,
      _gl: new Proxy(
        { getParameter: () => limit },
        { get: (gl, key) => Reflect.get(gl, key) ?? 0 },
      ),
      ...over,
    }) as unknown as Parameters<typeof pageProblem>[0];
  test('the pages need both WebGL and the image APIs, even on a capable GPU', () => {
    const names = ['Worker', 'createImageBitmap', 'OffscreenCanvas'] as const;
    const saved = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
    try {
      for (const name of names)
        Object.defineProperty(globalThis, name, { configurable: true, value: () => {} });
      expect(pageProblem(engine())).toBeNull();
      for (const name of names) {
        Reflect.deleteProperty(globalThis, name);
        expect(pageProblem(engine())).toContain(name);
        Object.defineProperty(globalThis, name, { configurable: true, value: () => {} });
      }
    } finally {
      names.forEach((name, i) => {
        if (saved[i]) Object.defineProperty(globalThis, name, saved[i]);
        else Reflect.deleteProperty(globalThis, name);
      });
    }
  });
  test('what stops the pages', () => {
    expect(pageProblem(engine({ isWebGPU: true }))).toContain('WebGPU');
    expect(pageProblem(engine({ webGLVersion: 1 }))).toContain('WebGL 2');
    expect(pageProblem(engine({}, 8))).not.toBeNull();
  });
  test('without a graphics card the lighter town is drawn', () => {
    expect(
      softwareProblem('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader)'),
    ).toContain('відеокарти');
    expect(softwareProblem('llvmpipe (LLVM 19.1, 256 bits)')).not.toBeNull();
    expect(softwareProblem('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)')).toBeNull();
    expect(softwareProblem('')).toBeNull();
  });
  test('a refusal lasts for the tab', () => {
    const storage = memory();
    expect(refusedPages(storage)).toBeNull();
    refusePages(storage, 'why');
    expect(refusedPages(storage)).toBe('why');
  });
  test('a tab that died while the town was loading goes on with the classic one', () => {
    const storage = memory();
    expect(beginTrial(storage)).toBeNull();
    endTrial(storage);
    expect(beginTrial(storage)).toBeNull();
    // No end: the browser closed the tab.
    expect(beginTrial(storage)).toContain('вкладка');
    expect(refusedPages(storage)).toContain('вкладка');
    expect(beginTrial(storage)).toBeNull();
    expect(beginTrial(null)).toBeNull();
  });
  test('the address wins over the constant', () => {
    expect(wantsPages(null, true)).toBe(true);
    expect(wantsPages('classic', true)).toBe(false);
    expect(wantsPages('pages', false)).toBe(true);
    expect(wantsPages(null, false)).toBe(false);
    expect(parseParams('?city=pages', '/build').pages).toBe(false);
  });
});

describe('a lost graphics card', () => {
  const names = ['document', 'location', 'sessionStorage'] as const;
  const own = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
  const page = Object.assign(new EventTarget(), { hidden: false });
  let starts = 0;
  beforeAll(() => {
    const values = {
      document: page,
      location: { reload: () => starts++ },
      sessionStorage: memory(),
    };
    for (const name of names)
      Object.defineProperty(globalThis, name, { configurable: true, value: values[name] });
  });
  afterAll(() =>
    names.forEach((name, i) => {
      if (own[i]) Object.defineProperty(globalThis, name, own[i]);
      else Reflect.deleteProperty(globalThis, name);
    }),
  );

  /** One life of the page: starts where the last one ended, loses the card, gets it back. */
  function live(where: 'hidden' | 'just back' | 'in sight', pages = true): string | null {
    let dispose!: () => void;
    const canvas = new EventTarget();
    const pose = { x: 1, y: 2, z: 3, yaw: 0, pitch: 0 };
    const s = {
      canvas,
      pace: pages ? {} : null,
      graphicsLost: new AbortController(),
      engine: { stopRenderLoop: () => undefined },
      free: { get: () => pose },
      resume: takeResume(sessionStorage),
      onDispose: (close: () => void) => (dispose = close),
    } as unknown as Parameters<typeof followLostContext>[0];
    const overlay = { showRestoring: () => undefined, showError: () => undefined };
    const restart = createRestart(s, overlay as never);
    followLostContext(s, overlay as never, restart);
    if (where === 'just back') page.dispatchEvent(new Event('visibilitychange'));
    page.hidden = where === 'hidden';
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    expect(s.graphicsLost.signal.aborted).toBe(true);
    page.hidden = false;
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    dispose();
    return refusedPages(sessionStorage);
  }

  test('twice in a row in front of the player: the classic town', () => {
    const warn = console.warn;
    console.warn = () => undefined;
    try {
      expect(live('hidden')).toBeNull();
      expect(live('in sight')).toBeNull();
      expect(live('just back')).toBeNull();
      expect(starts).toBe(3);
      sessionStorage.removeItem('bell.restarts');
      // A classic-only session must not disable the page renderer.
      expect(live('in sight', false)).toBeNull();
      expect(live('in sight', false)).toBeNull();
      sessionStorage.removeItem('bell.restarts');
      sessionStorage.removeItem('bell.resume');
      expect(live('in sight')).toBeNull();
      expect(live('in sight')).toContain('двічі');
    } finally {
      console.warn = warn;
    }
  });
});
