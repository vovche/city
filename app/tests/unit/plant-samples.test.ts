import { expect, test } from 'bun:test';
import { createTreeGeometry } from '../../src/render/forest/tree-geometry';
import type { TreeLibrary } from '../../src/render/forest/tree-library';
import { createTreePass } from '../../src/render/forest/tree-pass';
import { fakeGl } from './city-fake-gl';
import { fakePass, textures } from './city-pass-fixture';

const library: TreeLibrary = {
  species: [],
  models: [],
  vertices: new Uint8Array(),
  indices: new Uint32Array(),
  pictures: { leaves: [], leafNormals: [], barks: [] },
};

for (const canvasSamples of [0, 1, 4]) {
  test(`trees use the canvas (${canvasSamples} samples) and the town reads its own draw target`, () => {
    const targetSamples = canvasSamples > 1 ? 0 : 4;
    let reads = 0;
    const edges: number[] = [];
    const sources: string[] = [];
    const gl = fakeGl({
      getParameter(key: number) {
        if (key === gl.SAMPLES) reads++;
        return targetSamples;
      },
      shaderSource: (_: unknown, source: string) => sources.push(source),
      getUniformLocation: (_: unknown, name: string) => name,
      uniform1f(name: string, value: number) {
        if (name === 'uSoftEdges') edges.push(value);
      },
    });
    const { context, made, view } = fakePass(gl);
    const geometry = createTreeGeometry(gl, library);
    const city = { ...context, canvasSamples };
    sources.length = 0;
    const trees = createTreePass(city, library, geometry, {
      leaves: gl.createTexture(),
      leafNormals: null,
      barks: gl.createTexture(),
      bytes: 0,
      dispose() {},
    });
    expect(reads).toBe(0);
    expect(sources.some(source => source.includes('#define SMOOTH_EDGE'))).toBe(canvasSamples > 1);
    made.draw(view, textures);
    made.draw(view, textures);
    expect(reads).toBe(1);
    expect(edges).toEqual([Number(targetSamples > 1), Number(targetSamples > 1)]);
    trees.dispose();
    geometry.dispose();
  });
}
