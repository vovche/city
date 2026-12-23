import { afterEach, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { createCrossingDynamics, parseCrossingManifest } from '../../src/drive/crossing-dynamics';

const REAL = 'public/okhtyrka/crossings.json';
const cleanup: (() => void)[] = [];
afterEach(() => {
  for (const fn of cleanup.splice(0)) fn();
});

function build(raw: unknown) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  cleanup.push(() => {
    scene.dispose();
    engine.dispose();
  });
  const manifest = parseCrossingManifest(raw)!;
  const dyn = createCrossingDynamics(scene, manifest, []);
  return { scene, manifest, dyn };
}

function sample() {
  const crossing = (id: string, x: number, length: number) => ({
    id,
    name: id,
    centre: [x, 0],
    road: [0, 1],
    rail: [1, 0],
    halfLength: 1.5,
    halfWidth: 4,
    barriers: [
      { x: x + 5, z: -6, y: 11, angle: -Math.PI / 2, length, side: -1 },
      { x: x - 5, z: 6, y: 11, angle: Math.PI / 2, length, side: 1 },
    ],
    signals: [{ x: x + 8, z: -9, y: 13, angle: Math.PI, side: -1 }],
  });
  return {
    format: 'bell-okhtyrka-crossings',
    version: 1,
    lamp: { lateral: 0.24, forward: 0.125, radius: 0.115 },
    crossings: [crossing('a', 0, 5), crossing('b', 100, 5), crossing('c', 200, 8.3)],
    rails: [
      {
        id: 'r',
        points: [
          [-100, 10, 0],
          [400, 10, 0],
        ],
      },
    ],
  };
}

test('arms and lamps are thin instances: one mesh per arm length plus one for lamps', () => {
  const { scene } = build(sample());
  const meshes = scene.meshes.filter(m => m.name.startsWith('dynamic/crossing/'));
  expect(meshes.map(m => m.name).sort()).toEqual([
    'dynamic/crossing/arms500',
    'dynamic/crossing/arms830',
    'dynamic/crossing/lamps',
  ]);
  const count = (name: string) => (scene.getMeshByName(name) as unknown as Mesh).thinInstanceCount;
  expect(count('dynamic/crossing/arms500')).toBe(4);
  expect(count('dynamic/crossing/arms830')).toBe(2);
  expect(count('dynamic/crossing/lamps')).toBe(6);
});

test('lowering the arm rotates the instance matrix; state reports lit', () => {
  const { scene, dyn } = build(sample());
  const arms = scene.getMeshByName('dynamic/crossing/arms830') as unknown as Mesh;
  const data = (arms as unknown as { _thinInstanceDataStorage: { matrixData: Float32Array } })
    ._thinInstanceDataStorage.matrixData;
  const read = () => Array.from(data.subarray(0, 16));
  const up = read();
  dyn.debug.trigger('c', true);
  dyn.debug.snap();
  const down = read();
  expect(down).not.toEqual(up);
  // The arm tip (local +y * length/2) moved from straight up to horizontal.
  expect(up[5]).toBeCloseTo(1, 5);
  expect(down[5]).toBeCloseTo(0, 5);
  expect(dyn.debug.state().crossings.find(c => c.id === 'c')!.lit).toBe(true);
});

test('real manifest: draw-call meshes drop from 72 to a handful', () => {
  if (!existsSync(REAL)) return;
  const { scene, manifest } = build(JSON.parse(readFileSync(REAL, 'utf8')));
  const arms = manifest.crossings.reduce((n, c) => n + c.barriers.length, 0);
  const lamps = manifest.crossings.reduce((n, c) => n + c.signals.length * 2, 0);
  const after = scene.meshes.filter(m => m.name.startsWith('dynamic/crossing/')).length;
  console.log(`crossing meshes before=${arms + lamps} after=${after}`);
  expect(after).toBeLessThan((arms + lamps) / 5);
});
