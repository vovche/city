import { expect, test } from 'bun:test';
import { createForestLight } from '../../src/render/forest/far-light';
import { packFar } from '../../src/render/forest/far-records';
import { sortPlants } from '../../src/render/forest/plants';
import { createFrameBlock } from '../../src/render/light/frame-block';
import { fakeGl } from './city-fake-gl';

function forestLight(gl: WebGL2RenderingContext) {
  const records = packFar(sortPlants([{ x: 0, y: 0, z: 0, species: 0, look: 1, height: 12 }]));
  return createForestLight(
    { gl, frame: createFrameBlock(gl) },
    records,
    gl.createTexture(),
    new Uint8Array(),
    { width: 4096, size: 2048 },
  );
}

test('the forest links once, reads the current light before adding shade and sky for each sun', () => {
  const complete = 0x91b1;
  let ready = false;
  const calls: string[] = [];
  const steps: number[][] = [];
  const targets: WebGLTexture[] = [];
  const maps: WebGLTexture[] = [];
  const masks: boolean[][] = [];
  const released: WebGLProgram[] = [];
  let unit = 0;
  let mask: boolean[] = [];
  let uploads = 0;
  const gl = fakeGl({
    getExtension: () => ({ COMPLETION_STATUS_KHR: complete }),
    getProgramParameter: (_: unknown, key: number) => {
      calls.push('status');
      return key !== complete || ready;
    },
    linkProgram: () => calls.push('link'),
    getUniformBlockIndex: () => calls.push('block'),
    getUniformLocation: (_: unknown, name: string) => {
      calls.push(name);
      return name;
    },
    activeTexture: (value: number) => (unit = value),
    bindTexture: (_: number, texture: WebGLTexture) => {
      if (unit === gl.TEXTURE0 + 1) maps.push(texture);
    },
    framebufferTexture2D: (_: number, _at: number, _kind: number, texture: WebGLTexture) =>
      targets.push(texture),
    bufferSubData: () => uploads++,
    uniform3f: (_: unknown, ...parts: number[]) => steps.push(parts),
    colorMask: (...parts: boolean[]) => (mask = parts),
    drawArrays: () => masks.push(mask),
    deleteProgram: (program: WebGLProgram) => released.push(program),
  });
  const light = forestLight(gl);
  expect(light.ready()).toBe(false);
  expect(targets).toHaveLength(0);
  ready = true;
  expect(light.ready()).toBe(true);
  const a = gl.createTexture();
  const b = gl.createTexture();
  light.bake(a, [3, -4, 4]);
  const first = [...calls];
  light.bake(b, [0, 1, 0]);
  light.bake(a, [-1, 0, 0]);
  expect(calls).toEqual(first);
  expect(calls.filter(s => s === 'link')).toHaveLength(3);
  expect(calls.filter(s => s === 'block')).toHaveLength(1);
  expect(steps).toEqual([
    [0.00029297, 0.00039063, -1.6],
    [0, 0, 2],
    [-0.00048828, 0, 0],
  ]);
  expect(uploads).toBe(3);
  expect(maps).toHaveLength(3);
  for (const [i, map] of [a, b, a].entries()) {
    expect(maps[i]).toBe(map);
    expect(targets[i * 3]).toBe(light.texture);
    expect(targets[i * 3 + 1]).toBe(map);
    expect(targets[i * 3 + 2]).toBe(map);
    expect(masks.slice(i * 3, i * 3 + 3)).toEqual([
      [true, true, true, true],
      [true, false, false, false],
      [false, true, false, false],
    ]);
  }
  expect(released).toHaveLength(0);
  light.dispose();
  light.bake(a, [1, 0, 0]);
  expect(targets).toHaveLength(9);
  expect(released).toHaveLength(3);
  expect(new Set(released).size).toBe(3);
});

test('a failed forest light link releases the unfinished programs and its own texture', () => {
  let shaders = 0;
  let checked = 0;
  const released: WebGLProgram[] = [];
  const textures: WebGLTexture[] = [];
  const gl = fakeGl({
    getProgramParameter: () => ++checked !== 2,
    deleteShader: () => shaders++,
    deleteProgram: (program: WebGLProgram) => released.push(program),
    deleteTexture: (texture: WebGLTexture) => textures.push(texture),
  });
  const light = forestLight(gl);
  expect(() => light.ready()).toThrow('Shader');
  light.dispose();
  expect(shaders).toBe(6);
  expect(new Set(released).size).toBe(3);
  expect(textures).toHaveLength(1);
  expect(textures[0]).toBe(light.texture);
});

test('closing a forest during linking leaves no bake or duplicate release', async () => {
  const complete = 0x91b1;
  let ready = false;
  let draws = 0;
  let releases = 0;
  let done!: () => void;
  const closed = new Promise<void>(resolve => {
    done = resolve;
  });
  const gl = fakeGl({
    getExtension: () => ({ COMPLETION_STATUS_KHR: complete }),
    getProgramParameter: (_: unknown, key: number) => key !== complete || ready,
    deleteProgram: () => {
      if (++releases === 3) done();
    },
    drawArrays: () => draws++,
  });
  const light = forestLight(gl);
  expect(light.ready()).toBe(false);
  light.dispose();
  light.dispose();
  expect(releases).toBe(0);
  ready = true;
  await closed;
  expect(light.ready()).toBe(false);
  light.bake(gl.createTexture(), [0, 1, 0]);
  expect(draws).toBe(0);
  expect(releases).toBe(3);
});
