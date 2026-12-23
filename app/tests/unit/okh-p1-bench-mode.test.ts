import { expect, test } from 'bun:test';
import { benchmarkUrl, parseSettings } from '../../tools/city-bench-options';
import { frameStats } from '../../tools/city-frame-stats';

const host = 'http://localhost:41063';
const base = host + '/drive?quality=high';
const sumska = ['--sumska', '--dist', 'dist'];

test('omitting tiles preserves benchmark URLs byte for byte', () => {
  expect(benchmarkUrl(host, parseSettings([]))).toBe(base);
  expect(benchmarkUrl(host, parseSettings(sumska))).toBe(base);
  expect(benchmarkUrl(host, parseSettings(['--radius', '1,2,3,4']))).toBe(base + '&radius=1,2,3,4');
});

for (const mode of ['binary', 'worker-binary'] as const) {
  test(`passes ${mode} through both benchmark routes`, () => {
    const args = ['--tiles', mode];
    expect(benchmarkUrl(host, parseSettings(args))).toBe(base + '&tiles=' + mode);
    const settings = parseSettings([...sumska, ...args]);
    expect(settings.tiles).toBe(mode);
    expect(benchmarkUrl(host, settings)).toBe(base + '&tiles=' + mode);
  });
}

test('rejects missing, invalid and repeated tile modes', () => {
  for (const values of [
    [],
    [''],
    ['default'],
    ['--sumska'],
    ['binary', '--tiles', 'binary'],
    ['binary', '--tiles', 'worker-binary'],
  ]) {
    expect(() => parseSettings(['--tiles', ...values])).toThrow('--tiles');
  }
});

test('tile selection preserves Sumska restrictions', () => {
  for (const option of [
    ['--radius', '1,2,3,4'],
    ['--out', 'shots'],
    ['--seconds', '2'],
  ]) {
    expect(() => parseSettings([...sumska, '--tiles', 'binary', ...option])).toThrow('--sumska');
  }
});

test('counts only frames strictly above the 30 fps budget', () => {
  expect(frameStats([33, 1000 / 30, 33.334, 50]).over30fpsBudget).toBe(2);
});
