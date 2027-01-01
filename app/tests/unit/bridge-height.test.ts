import { expect, test } from 'bun:test';
import { OKHTYRKA } from '../../src/app/town';
import { OVERHEAD_M, readBridges } from '../../src/traffic/bridge-height';

test('the bridge index includes both sides and ramps but stops at the landings across cell boundaries', () => {
  const rows = [[3, -96, -64, 10, 104, -64, 18]];
  const profile = readBridges(rows);
  expect(readBridges(rows)).toBe(profile);
  for (let x = -100; x <= 108; x++) {
    const t = Math.max(0, Math.min(1, (x + 96) / 200));
    for (let dz = -4; dz <= 4; dz += 0.5) {
      const deck = x >= -96 && x <= 104 && Math.abs(dz) <= 3.6 ? 10 + 8 * t : null;
      expect(profile.heightAt(x, -64 + dz)).toBe(deck);
    }
  }
  expect(profile.heightAt(-64, 0)).toBeNull();
  expect(profile.heightAt(NaN, -64)).toBeNull();
});

test('a very long span is checked without filling the whole grid and the highest deck wins', () => {
  const profile = readBridges([
    [3, [-20000, -20000, 14, 20000, 20000, 14]],
    [2, -10, 0, 12, 10, 0, 12],
    [2, 80, 80, 19, 90, 90, 19],
    [2, 80, 80, 11, 90, 90, 11],
    [2, 84, 84, 99, 84, 84, 99],
  ]);
  expect(profile.heightAt(0, 0)).toBe(14);
  expect(profile.heightAt(9, 0)).toBe(12);
  expect(profile.heightAt(85, 85)).toBe(19);
  expect(profile.heightAt(-1234, -1234)).toBe(14);
  expect(profile.heightAt(-1234, 1234)).toBeNull();
  expect(readBridges([[2, 0, 0, 4, 0, 20, 4]]).heightAt(0, 0)).toBe(4);
});

test('wide ramps use the nearest segment, not the highest sample within a road width', () => {
  const profile = readBridges([[12.3, 0, 0, 17, 1.5, -2, 16.9, 3, -4, 16.8, 4.5, -6, 16.7]]);
  expect(profile.heightAt(2.25, -3)).toBeCloseTo(16.85);
  expect(profile.heightAt(4.5, -6)).toBeCloseTo(16.7);
  expect(profile.heightAt(4.56, -6.08)).toBeNull();
  expect(profile.heightAt(-0.06, 0.08)).toBeNull();
});

test('a high deck is a roof for whoever passes under it and the road for whoever is on it', () => {
  const bridge = readBridges([[4, 0, -50, 42, 0, 50, 41]]);
  expect(bridge.heightAt(0, 0)).toBeCloseTo(41.5);
  expect(bridge.heightAt(0, 0, 41)).toBeCloseTo(41.5);
  expect(bridge.heightAt(0, 0, 9)).toBeNull();
});

test('the room under a deck is a setting of the town: 4 m, and 2.2 m in Kamianets', async () => {
  expect(OKHTYRKA.overheadM).toBeUndefined();
  expect(OVERHEAD_M).toBe(4);
  const module = new URL('../../src/traffic/bridge-height.ts', import.meta.url).href;
  // A street at 13.4 under the hanging bridge of Zinkivtsi, then the ramp of a bridge from the ground.
  const code = `globalThis.location = { search: '?city=kamianets' };
    const { readBridges } = await import(${JSON.stringify(module)});
    const hanging = readBridges([[0.8, -771.79, -706.02, 15.68, -750.52, -694.58, 17.23]]);
    const ramp = readBridges([[5, 0, 0, 10, 100, 0, 18]]);
    const climb = [];
    for (const back of [false, true])
      for (let i = 0, y = back ? 18 : 10; i <= 100; i++) climb.push((y = ramp.heightAt(back ? 100 - i : i, 0, y)));
    console.log(JSON.stringify([hanging.heightAt(-762, -701, 13.6), hanging.heightAt(-762, -701, 16.4), climb.includes(null)]));`;
  const run = Bun.spawn([process.execPath, '-e', code], { stdout: 'pipe', stderr: 'inherit' });
  const [under, above, fell] = JSON.parse(await new Response(run.stdout).text());
  expect(under).toBeNull();
  expect(above).toBeGreaterThan(16);
  expect(fell).toBe(false);
  const home = readBridges([[0.8, -771.79, -706.02, 15.68, -750.52, -694.58, 17.23]]);
  expect(home.heightAt(-762, -701, 13.6)).toBeGreaterThan(16);
});
