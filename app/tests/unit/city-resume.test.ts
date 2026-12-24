import { describe, expect, test } from 'bun:test';
import {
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
  test('what stops the pages', () => {
    expect(pageProblem(engine())).toBeNull();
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
  test('the address wins over the constant', () => {
    expect(wantsPages(null, true)).toBe(true);
    expect(wantsPages('classic', true)).toBe(false);
    expect(wantsPages('pages', false)).toBe(true);
    expect(wantsPages(null, false)).toBe(false);
    expect(parseParams('?city=pages', '/build').pages).toBe(false);
  });
});
