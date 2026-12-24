import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Scene } from '@babylonjs/core/scene';
import { chooseLamps, LIT_LAMPS } from '../../src/render/lamps/lamp-light';
import { createLampSites, setLampDown } from '../../src/render/lamps/lamp-sites';
import { createStreetLamps } from '../../src/render/lamps/street-lamps';

function setup() {
  const scene = new Scene(new NullEngine());
  const head = (x: number, z: number) => {
    const box = CreateBox('head', { width: 0.32, height: 0.15, depth: 0.6 }, scene);
    box.position.set(x, 6.5, z);
    box.material = new StandardMaterial('lamp_head', scene);
    return box;
  };
  return { scene, head };
}

test('lamps are found by their heads, once each, and forgotten with their tile', () => {
  const { scene, head } = setup();
  try {
    const sites = createLampSites(scene);
    expect(sites.refresh()).toBe(false);
    // The second box is the far twin of the first; the third straddles a grid line.
    const first = head(10, 20);
    const twin = head(10, 20);
    head(-1.5, 3);
    expect(sites.refresh()).toBe(true);
    expect(sites.refresh()).toBe(false);
    const list = [...sites.list()].sort((a, b) => b.x - a.x);
    expect(list.length).toBe(2);
    expect(list[0]!.x).toBeCloseTo(10, 4);
    expect(list[0]!.y).toBeCloseTo(6.5, 4);
    expect(list[1]!.z).toBeCloseTo(3, 4);
    first.dispose();
    twin.dispose();
    expect(sites.refresh()).toBe(true);
    expect(sites.list().length).toBe(1);
  } finally {
    scene.dispose();
  }
});

test('the nearest lamps are lit and the last of them fade out instead of popping', () => {
  const sites = Array.from({ length: LIT_LAMPS + 3 }, (_, i) => ({ x: i * 10, y: 6, z: 0 }));
  const out = new Float32Array(LIT_LAMPS * 4);
  chooseLamps(sites, 0, 0, out);
  const strength = (i: number) => out[i * 4 + 3]!;
  expect([out[0], out[1], out[2], strength(0)]).toEqual([0, 6, 0, 1]);
  expect(strength(LIT_LAMPS - 1)).toBeLessThan(0.6);
  // At the moment two lamps swap places both are dark.
  chooseLamps(sites, 0, 0, out);
  const swap = chooseLamps(
    [...sites.slice(0, LIT_LAMPS - 1), { x: 80, y: 6, z: 0 }, { x: 80, y: 6, z: 1 }],
    0,
    0,
    out,
  );
  expect(swap[(LIT_LAMPS - 1) * 4 + 3]!).toBeLessThan(0.01);
  chooseLamps(sites.slice(0, 2), 0, 0, out);
  expect([strength(1), strength(2)]).toEqual([1, 0]);
});

test('switching the lamps asks for new shaders once and shows one mesh for all heads', () => {
  const { scene, head } = setup();
  try {
    head(0, 0);
    head(50, 0);
    const lamps = createStreetLamps(scene);
    expect(lamps.setLevel(0)).toBe(false);
    expect(lamps.setLevel(1)).toBe(true);
    expect(lamps.setLevel(1)).toBe(false);
    lamps.update({ x: 0, z: 0 });
    const glow = scene.getMeshByName('lamp-glow')!;
    expect(glow.isEnabled()).toBe(true);
    expect((glow as unknown as { thinInstanceCount: number }).thinInstanceCount).toBe(2);
    // A fallen lamp goes out in the next frame, not with the next look at the tiles.
    setLampDown(scene, 'lamp', [{ x: 50.2, y: 6.5, z: 0 }]);
    lamps.update({ x: 0, z: 0 });
    expect((glow as unknown as { thinInstanceCount: number }).thinInstanceCount).toBe(1);
    setLampDown(scene, 'lamp', null);
    lamps.update({ x: 0, z: 0 });
    expect((glow as unknown as { thinInstanceCount: number }).thinInstanceCount).toBe(2);
    lamps.dispose();
    expect(scene.getMeshByName('lamp-glow')).toBeNull();
  } finally {
    scene.dispose();
  }
});
