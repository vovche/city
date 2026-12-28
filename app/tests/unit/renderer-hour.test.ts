import { expect, test } from 'bun:test';
import { createRendererHour } from '../../src/render/city/renderer-hour';
import { FRAME_FLOATS } from '../../src/render/light/frame-block';
import { HOUR_LOOKS } from '../../src/render/light/hour-look';
import { fakeGl } from './city-fake-gl';

const COMPLETE = 0x91b1;

for (const pending of [true, false]) {
  test(`reversing dusk releases a ${pending ? 'pending' : 'linked'} light map program once`, async () => {
    let complete = !pending;
    let draws = 0;
    let statusChecks = 0;
    let programs = 0;
    let done!: () => void;
    const released = new Promise<void>(resolve => {
      done = resolve;
    });
    const shaders = new Set<WebGLShader>();
    const gl = fakeGl({
      getExtension: () => ({ COMPLETION_STATUS_KHR: COMPLETE }),
      getProgramParameter: (_: unknown, key: number) => {
        if (key === COMPLETE) return complete;
        statusChecks++;
        return true;
      },
      drawArrays: () => draws++,
      deleteShader: (shader: WebGLShader) => shaders.add(shader),
      deleteProgram: () => {
        programs++;
        done();
      },
    });
    const hour = createRendererHour({
      gl,
      values: new Float32Array(FRAME_FLOATS),
      raw: work => work(),
      hour: HOUR_LOOKS.day,
      heights: gl.createTexture(),
      lightMap: gl.createTexture(),
      meta: {
        image: '',
        size: 16,
        x0: 0,
        z0: 0,
        width: 64,
        depth: 64,
        heightScale: 0.25,
        groundMin: 0,
        groundRange: 100,
      },
      onSun() {
        throw new Error('cancelled sun swapped');
      },
    });
    const dusk = hour.prepareSun(HOUR_LOOKS.dusk.towards);
    hour.step();
    expect(dusk()).toBe(false);
    expect(hour.prepareSun(HOUR_LOOKS.day.towards)()).toBe(true);
    expect(shaders.size).toBe(2);
    expect(programs).toBe(pending ? 0 : 1);

    complete = true;
    await released;
    expect(dusk()).toBe(true);
    hour.step();
    hour.swapSun();
    hour.dispose();
    expect(draws).toBe(pending ? 0 : 1);
    expect(statusChecks).toBe(pending ? 0 : 1);
    expect(programs).toBe(1);
  });
}
