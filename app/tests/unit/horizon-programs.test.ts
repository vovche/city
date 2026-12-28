import { expect, test } from 'bun:test';
import type { CityContext } from '../../src/render/city/city-layer';
import { createLandPrograms } from '../../src/render/city/horizon/land-programs';
import { LAND_CUTOUT_LIMIT } from '../../src/render/city/horizon/land-shaders';
import { fakeGl } from './city-fake-gl';

function setup(mode: 'normal' | 'lean' | 'serial' | 'no survey' = 'normal') {
  const state = { link: 'pending', extensions: 0, programs: 0, shaders: 0, active: 0 };
  const deleted: number[] = [];
  const released: number[] = [];
  const sources: string[] = [];
  const problems: string[] = [];
  const counts: number[] = [];
  const uploads: Float32Array[] = [];
  let bounds = new Float32Array();
  const gl = fakeGl({
    getExtension() {
      state.extensions++;
      return mode === 'serial' ? null : { COMPLETION_STATUS_KHR: -1 };
    },
    createProgram: () => ++state.programs,
    createShader: () => ++state.shaders,
    shaderSource: (_: number, source: string) => sources.push(source),
    linkProgram(program: number) {
      if (program === 2 && state.link === 'throw') throw new Error('failed to start');
    },
    getProgramParameter(program: number, key: number) {
      if (program === 1) return true;
      if (key === -1) return state.link !== 'pending';
      if (state.link === 'pending') throw new Error('synchronous link query');
      return state.link === 'ready';
    },
    useProgram: (program: number) => void (state.active = program),
    getUniformLocation: (_: number, name: string) => name,
    uniform1i(name: string, value: number) {
      if (name === 'uLandCutoutCount') counts.push(value);
    },
    uniform4fv: (_: string, values: Float32Array) => uploads.push(values),
    deleteShader: (shader: number) => released.push(shader),
    deleteProgram: (program: number) => deleted.push(program),
  });
  const context = {
    gl,
    raw: (work: () => unknown) => work(),
    frame: { connect() {} },
    lean: mode === 'lean',
    scans: [],
    programs: [],
  } as unknown as CityContext;
  const land = createLandPrograms({
    context,
    pink: true,
    cutouts: mode === 'no survey' ? undefined : () => bounds,
    onProblem: message => problems.push(message),
  });
  function draw(count = 0, ready = true) {
    bounds = new Float32Array(count * 4);
    const before = state.extensions;
    const program = land.bind(ready);
    expect(state.extensions).toBe(before);
    expect(state.active).toBe(Number(program.program));
    if (count) expect(uploads.at(-1)).toBe(bounds);
    return state.active;
  }
  expect(land.ready()).toBe(true);
  return { land, context, draw, state, deleted, released, sources, problems, counts };
}

test('land uses the full shader until the pictures and the optional link are ready', async () => {
  const { land, context, draw, state, sources, counts, deleted, released, problems } = setup();
  expect(draw(0, false)).toBe(1);
  expect(draw(1)).toBe(1);
  await Promise.resolve();
  expect(state.programs).toBe(1);
  expect(draw()).toBe(1);
  await Promise.resolve();
  expect(context.programs).toHaveLength(1);
  expect(state.programs).toBe(2);
  expect(land.ready()).toBe(true);
  expect(draw()).toBe(1);
  state.link = 'ready';
  expect(draw()).toBe(2);
  expect(draw(LAND_CUTOUT_LIMIT)).toBe(1);
  expect(draw()).toBe(2);
  expect(() => draw(LAND_CUTOUT_LIMIT + 1)).toThrow('capacity');
  expect(counts).toEqual([0, 1, 0, 0, LAND_CUTOUT_LIMIT]);
  expect(sources[1]).toContain('#define SURVEY_CUTOUTS');
  expect(sources[3]).not.toContain('#define SURVEY_CUTOUTS');
  expect(sources[3]).toContain('#define SHOW_LAND');
  expect(problems).toEqual([]);
  land.dispose();
  expect(deleted.sort()).toEqual([1, 2]);
  expect(released.sort()).toEqual([1, 2, 3, 4]);
});

for (const mode of ['lean', 'serial', 'no survey'] as const) {
  test(`land uses only the original shader with ${mode}`, async () => {
    const { draw, land, state } = setup(mode);
    draw();
    await Promise.resolve();
    expect(draw()).toBe(1);
    expect(state.programs).toBe(1);
    land.dispose();
  });
}

for (const result of ['throw', 'refused']) {
  test(`a failed optional shader keeps the land and never retries (${result})`, async () => {
    const { draw, land, state, deleted, problems, released } = setup();
    state.link = result;
    draw();
    await Promise.resolve();
    expect(draw()).toBe(1);
    expect(draw(1)).toBe(1);
    await Promise.resolve();
    expect(state.programs).toBe(2);
    expect(problems).toHaveLength(1);
    land.dispose();
    expect(deleted).toEqual([2, 1]);
    expect(released.sort()).toEqual([1, 2, 3, 4]);
  });
}

test('disposing before the queued link avoids a late compile', async () => {
  const { draw, land, deleted, state } = setup();
  draw();
  land.dispose();
  await Promise.resolve();
  expect(state.programs).toBe(1);
  expect(deleted).toEqual([1]);
});

test('closing during a link releases the shaders and waits to delete the pending program', async () => {
  const { land, context, draw, state, deleted, released } = setup();
  draw();
  await Promise.resolve();
  const finished = new Promise<void>(resolve => {
    const remove = context.gl.deleteProgram;
    context.gl.deleteProgram = program => {
      remove(program);
      if (deleted.length === 2) resolve();
    };
  });
  land.dispose();
  expect(deleted).toEqual([1]);
  expect(released.sort()).toEqual([1, 2, 3, 4]);
  state.link = 'ready';
  await finished;
  expect(deleted).toEqual([1, 2]);
  expect(state.active).toBe(1);
});
