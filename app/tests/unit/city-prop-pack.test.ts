import { expect, test } from 'bun:test';
import { LOOSE, LOOSE_BYTES } from '../../src/render/city/loose-format';
import { HEIGHT_STEPS, POSITION_BYTES, SURFACE_BYTES } from '../../src/render/city/page-format';
import { packPage } from '../../src/render/city/page-pack';
import { findPageProps } from '../../src/render/city/page-prop-find';
import { packProps } from '../../src/render/city/page-prop-pack';
import { planThings } from '../../src/render/city/page-things';
import { BOUNDS, GROUND_Y, inventedTile } from './city-page-fixture';

function fixture() {
  const source = inventedTile();
  const post = source.parts.find(p => p.material === 'pole_wood')!;
  const found = findPageProps([{ ...post, node: 'static/okhtyrka/pole_wood' }], () => GROUND_Y);
  const page = packPage(source, planThings(source.parts), {
    id: 'one',
    variant: 'near',
    bounds: BOUNDS,
  });
  return { page, pole: found.things[0]! };
}

test('props sharing page vertices each keep local corner numbers and all surface bytes', () => {
  const { page, pole } = fixture();
  const found = { things: [pole, { ...pole, id: 'neighbour' }], wires: [] };
  // Two interleaved runs per pole, sharing corners both within a pole and between poles.
  const indices = Uint32Array.of(0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 1);
  const surface = new Uint8Array(page.vertices, page.vertexCount * POSITION_BYTES);
  for (let i = 0; i < 5 * SURFACE_BYTES; i++) surface[i] = 255 - i;
  const props = packProps(
    { ...page, indexBytes: 4, indices: indices.buffer },
    found,
    found.things.map(({ id }, i) => ({
      id,
      kind: 'prop',
      box: [],
      runs: [
        [i * 3, 3],
        [6 + i * 3, 3],
      ],
    })),
  );
  expect([...props.cornerStarts]).toEqual([0, 5, 9]);
  expect([...props.indices]).toEqual([0, 1, 2, 2, 3, 4, 0, 1, 2, 3, 2, 1]);
  const loose = new Uint8Array(props.corners);
  [0, 1, 2, 3, 4, 2, 1, 3, 4].forEach((v, i) => {
    const o = i * LOOSE_BYTES;
    const from = v * SURFACE_BYTES;
    expect(loose.slice(o + LOOSE.normal, o + LOOSE.part)).toEqual(
      surface.slice(from, from + SURFACE_BYTES - 1),
    );
    expect(loose[o + LOOSE.part]).toBe(0);
  });
});

test('a shelter still splits disconnected corners into separate pieces', () => {
  const { page, pole } = fixture();
  // Two triangles of the same material, separated by two metres in one frame.
  const positions = new Int16Array(page.vertices, 0, page.vertexCount * 4);
  const points = [
    [0, 0],
    [1, 0],
    [0, 1],
    [3, 0],
    [4, 0],
    [3, 1],
  ] as const;
  points.forEach(([x, y], v) => positions.set([x * page.fineSteps, y * HEIGHT_STEPS, 0, 0], v * 4));
  const shelter = { ...pole, thing: { ...pole.thing, kind: 'shelter' as const } };
  const props = packProps(
    { ...page, indexBytes: 2, indices: Uint16Array.of(0, 1, 2, 3, 4, 5).buffer },
    { things: [shelter], wires: [] },
    [{ id: shelter.id, kind: 'prop', box: [], runs: [[0, 6]] }],
  );
  const corners = new Uint8Array(props.corners);
  const parts = Array.from({ length: 6 }, (_, i) => corners[i * LOOSE_BYTES + LOOSE.part]);
  expect(parts).toEqual([0, 0, 0, 1, 1, 1]);
});
