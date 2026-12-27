// The car files of the game as the page renderer takes them in.
import { describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { refinePanels } from '../../src/render/cars/car-curves';
import { fitBody } from '../../src/render/cars/car-fittings';
import { readCarFile } from '../../src/render/cars/car-file';
import { CAR_VERTEX_BYTES, MODEL_TEXEL, PLACE_STEPS } from '../../src/render/cars/car-format';
import { packCar } from '../../src/render/cars/car-pack';
import { decodeMeshoptGlb } from '../../src/render/tile-decode';
import { parseCarManifest } from '../../src/traffic/car-catalog';
import { partClassByte, WHEEL_KIND } from '../../src/traffic/car-parts';
import { withWheels } from '../../src/traffic/car-wheels';

const root = resolve(import.meta.dir, '../../public/assets/cars');
const specs = parseCarManifest(await Bun.file(`${root}/manifest.json`).json())!;

describe.each(specs.map(spec => [spec.id, spec] as const))('%s', (id, spec) => {
  test('packs into levels that stand on the road', async () => {
    const { file, wheels, length, width, height } = spec;
    const glb = await Bun.file(`${root}/${file}`).arrayBuffer();
    const { levels: bodies, picture } = readCarFile(await decodeMeshoptGlb(glb, MeshoptDecoder));
    const finest = bodies[0]!;
    const refined = refinePanels(finest);
    expect(refined.indices.length).toBeGreaterThan(finest.indices.length);
    expect(refined.indices.length).toBeLessThanOrEqual(2 * finest.indices.length);
    expect(refined.positions.every(Number.isFinite)).toBe(true);
    const levels = bodies.map((body, i) => {
      const shell = fitBody(i === 0 ? refined : body, id, height, i);
      if (i === 0) {
        const fittings = shell.colours.subarray(refined.colours.length);
        for (const part of ['frontLamp', 'rearLamp'] as const)
          expect(fittings.some((n, k) => k % 4 === 3 && n === partClassByte(part))).toBe(true);
        expect(shell.indices.length - refined.indices.length).toBeLessThan(6000);
      } else if (spec.role !== 'police') expect(shell).toBe(body);
      if (spec.role === 'police')
        expect(shell.positions.some((n, k) => k % 3 === 1 && n > height + 0.1)).toBe(true);
      return wheels ? withWheels(shell, wheels, i, undefined, id, true) : shell;
    });
    expect(levels[0]!.normals.every(Number.isFinite)).toBe(true);
    const car = packCar(levels, {
      id,
      size: { length, width, height },
      wheelRadius: kind => (kind === WHEEL_KIND.front ? wheels?.front : wheels?.rear)?.radius ?? 0,
    });
    expect(picture).not.toBeNull();
    const counts = car.levels.map(({ count }) => count);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    const vertices = car.vertices.byteLength / CAR_VERTEX_BYTES;
    expect(car.indices.every(index => index < vertices)).toBe(true);
    const places = new Int16Array(car.vertices.buffer);
    let lowest = Infinity;
    for (let v = 0; v < vertices; v++)
      lowest = Math.min(lowest, places[(v * CAR_VERTEX_BYTES) / 2 + 1]! / PLACE_STEPS);
    expect(Math.abs(lowest)).toBeLessThan(0.05);
    const texel = (at: number, k: number): number => car.row[at * 4 + k]!;
    expect(texel(MODEL_TEXEL.cabinMin, 1)).toBeGreaterThan(0.5);
    expect(texel(MODEL_TEXEL.cabinMax, 1)).toBeLessThan(height + 0.05);
    // Ahead of the middle and behind it; a bubble car carries its headlamps far back.
    expect(texel(MODEL_TEXEL.frontLamp, 2)).toBeLessThan(-length * 0.25);
    expect(texel(MODEL_TEXEL.rearLamp, 2)).toBeGreaterThan(length * 0.25);
    if (process.env.PRINT_CARS)
      console.log(
        id,
        car.vertices.byteLength + car.indices.byteLength,
        counts.map(n => n / 3),
      );
  });
});
