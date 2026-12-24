// Asks the driver once whether pressed layers really come out right: a known picture goes the whole
// way with the real programs and sizes and is read back. A driver that fails gets plain pixels.
import { FULLSCREEN_VERTEX, createProgram } from '../gl-program';
import type { LayerArray, LayerPress } from './layer-press';
import { CHECK_FRAGMENT } from './press-glsl';

const SIDE = 64;
/** Mean error of a channel that good blocks stay far under, of 255. */
const ALLOWED_ERROR = 6;

/** Slow waves with a turn in them: a swapped row, column, channel or level shows as a large error. */
export function testPicture(side = SIDE): { data: Uint8Array; side: number } {
  const data = new Uint8Array(side * side * 4);
  const wave = (v: number): number => Math.round(127.5 + 110 * Math.sin((v / side) * 2 * Math.PI));
  for (let y = 0, o = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const light = wave(x + 2 * y);
      data[o++] = light;
      data[o++] = Math.round(light * 0.5 + (y * 120) / side);
      data[o++] = 255 - light;
      data[o++] = wave(y);
    }
  return { data, side };
}

export function meanError(a: ArrayLike<number>, b: ArrayLike<number>, channels: number): number {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < a.length; i++)
    if (i % 4 < channels) {
      sum += Math.abs(a[i]! - b[i]!);
      count++;
    }
  return sum / count;
}

/** A square level of a layer, up to `side` texels, as the game samples it; stalls the GPU. */
export function readLayer(
  gl: WebGL2RenderingContext,
  { texture, kind }: LayerArray,
  layer: number,
  level: number,
  side: number,
): Uint8Array {
  const program = createProgram(gl, {
    name: 'press check',
    vertex: FULLSCREEN_VERTEX,
    fragment: CHECK_FRAGMENT,
    units: { uLayers: 0 },
  });
  while (!program.ready());
  const target = gl.createRenderbuffer();
  const frame = gl.createFramebuffer();
  const vertices = gl.createVertexArray();
  gl.bindRenderbuffer(gl.RENDERBUFFER, target);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, side, side);
  gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, target);
  gl.viewport(0, 0, side, side);
  for (const state of [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST])
    gl.disable(state);
  gl.colorMask(true, true, true, true);
  gl.useProgram(program.program);
  gl.uniform3f(program.uniform('uRead'), layer, level, kind === 'colour' ? 1 : 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.bindVertexArray(vertices);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const pixels = new Uint8Array(side * side * 4);
  gl.pixelStorei(gl.PACK_ALIGNMENT, 4);
  gl.readPixels(0, 0, side, side, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  gl.bindVertexArray(null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteVertexArray(vertices);
  gl.deleteFramebuffer(frame);
  gl.deleteRenderbuffer(target);
  gl.deleteProgram(program.program);
  return pixels;
}

/** Presses the test picture into arrays of the real sizes and compares. */
export function* pressWorks(
  gl: WebGL2RenderingContext,
  press: LayerPress,
  sides: { colour: number; pair: number },
): Generator<void, boolean, void> {
  const picture = testPicture();
  for (const kind of ['colour', 'pair'] as const) {
    const array = press.createArray(kind, sides[kind], 1);
    while (!press.ready()) yield;
    for (const step of press.press(array, 0, picture)) void (yield void step);
    const level = Math.log2(sides[kind] / SIDE);
    const seen = readLayer(gl, array, 0, level, SIDE);
    gl.deleteTexture(array.texture);
    if (meanError(seen, picture.data, kind === 'colour' ? 4 : 2) > ALLOWED_ERROR) return false;
  }
  return true;
}
