import { expect, test } from 'bun:test';
import { createFarPass } from '../../src/render/forest/far-pass';
import { packFar } from '../../src/render/forest/far-records';
import { createForest } from '../../src/render/forest/forest-layer';
import { FOREST_LOOKS } from '../../src/render/forest/forest-reach';
import { sortPlants } from '../../src/render/forest/plants';
import { makeStandInShapes } from '../../src/render/forest/stand-in-trees';
import { readLibrary } from '../../src/render/forest/tree-library';
import { createTreePass } from '../../src/render/forest/tree-pass';
import { fakeGl } from './city-fake-gl';
import { fakePass } from './city-pass-fixture';

test('still trees rebind both lists after other passes while falling trees keep uploading', () => {
  const bound: WebGLTexture[] = [];
  const uploads: WebGLTexture[] = [];
  const gl = fakeGl({
    bindTexture(_target: number, texture: WebGLTexture) {
      bound.push(texture);
    },
    texSubImage2D() {
      uploads.push(bound.at(-1)!);
    },
  });
  const pass = fakePass(gl);
  const context = { ...pass.context, raw: <T>(run: () => T) => run() };
  const { view } = pass;
  const plants = sortPlants(
    [0, 170].map(x => ({ x, y: 0, z: 0, species: 0, look: 1, height: 12 })),
  );
  const library = readLibrary(makeStandInShapes());
  const geometry = { vertices: gl.createVertexArray(), bytes: 0, dispose() {} };
  const look = structuredClone(FOREST_LOOKS.medium);
  const solid = createTreePass(context, library, geometry, {
    leaves: gl.createTexture(),
    barks: gl.createTexture(),
    leafNormals: null,
    bytes: 0,
    dispose() {},
  });
  const far = createFarPass(
    context,
    packFar(plants),
    gl.createTexture(),
    { texture: gl.createTexture(), dispose() {} },
    {
      pictures: gl.createTexture(),
      colours: gl.createTexture(),
      pictureOf: [0],
      shapes: new Float32Array(4),
      tile: look.tile,
      bytes: 0,
      dispose() {},
    },
    look.far,
  );
  const forest = createForest({
    context,
    look,
    plants,
    library,
    geometry,
    solid,
    far,
    onShade() {},
  });
  const draw = () => {
    bound.length = uploads.length = 0;
    forest.prepare!(view);
    forest.draw!(view);
    forest.drawLate!(view);
  };
  draw();
  expect(forest.stats.solid).toBe(1);
  expect(uploads.length).toBe(2);
  const first = [...uploads];
  forest.drawDepth!({ ...view, projection: new Float32Array(16) });
  forest.drawReflection!(view);
  draw();
  expect(uploads.length).toBe(0);
  for (const texture of first) expect(bound.includes(texture)).toBe(true);

  view.eye[2] = 1;
  draw();
  expect(uploads.length).toBe(2);
  expect(forest.fell(0, 0, 1, 0)).toBe(true);
  draw();
  expect(forest.stats.solid).toBe(0);
  draw();
  expect(uploads.length).toBe(1);
  forest.replant();
  draw();
  expect(forest.stats.solid).toBe(1);
  expect(uploads.length).toBe(2);
  draw();
  expect(uploads.length).toBe(0);
  forest.dispose();
});
