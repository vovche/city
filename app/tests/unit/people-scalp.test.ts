// Scalp mask regression: synthetic head/cap coverage, brow/neck guard, fade,
// style off-switches, cache identity and the 5k×5k grid budget.
import { afterEach, describe, expect, test } from 'bun:test';
import {
  SCALP_FADE_M,
  SCALP_NEAR_M,
  SCALP_TOP_MARGIN_M,
  clearScalpCache,
  computeScalpWeights,
  fillScalpColors,
  scalpCacheSize,
  scalpWeightsFor,
} from '../../src/render/avatars/people-scalp';

/** Fibonacci sphere points; `minYFraction` keeps only the top cap. */
function spherePoints(count: number, radius: number, minYFraction = -1): Float32Array {
  const values: number[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const yNorm = 1 - (2 * (i + 0.5)) / count;
    if (yNorm < minYFraction) continue;
    const r = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
    const theta = golden * i;
    values.push(Math.cos(theta) * r * radius, yNorm * radius, Math.sin(theta) * r * radius);
  }
  return new Float32Array(values);
}

afterEach(() => clearScalpCache());

describe('scalp mask', () => {
  test('synthetic sphere head + cap hair: cap gets 1, face and neck get 0', () => {
    const head = spherePoints(300, 0.1);
    // Hair shell sits 5 mm outside the top cap (down to below the brow guard).
    const hair = spherePoints(300, 0.105, 0.1);
    const weights = computeScalpWeights(head, hair, { style: 'short04' });
    const headTopY = 0.1;
    const guardY = headTopY - SCALP_TOP_MARGIN_M;
    let cap = 0;
    let belowGuard = 0;
    for (let i = 0; i < head.length / 3; i++) {
      const y = head[i * 3 + 1]!;
      if (y > guardY + 0.005) {
        expect(weights[i]).toBe(1);
        cap++;
      } else if (y <= guardY) {
        expect(weights[i]).toBe(0);
        belowGuard++;
      }
    }
    expect(cap).toBeGreaterThan(20);
    expect(belowGuard).toBeGreaterThan(150);
  });

  test('skips buried hair vertices: face, neck and lower sides stay skin', () => {
    const head = new Float32Array([
      0,
      1,
      0, // top
      0.05,
      1,
      0, // top side
      0.05,
      0.9,
      0.05, // ear/jaw below the guard
      0,
      0.5,
      0, // neck
    ]);
    const hair = new Float32Array([
      0, 1, 0.005, 0.05, 1, 0.005,
      // Side hair card hangs next to the ear/cheek below the guard.
      0.05, 0.9, 0.055, 0, 0.5, 0.005,
    ]);
    const weights = computeScalpWeights(head, hair, { style: 'long01' });
    expect(weights[0]).toBe(1);
    expect(weights[1]).toBe(1);
    expect(weights[2]).toBe(0);
    expect(weights[3]).toBe(0);
  });

  test('soft falloff from 1 at SCALP_NEAR_M to 0 at NEAR + FADE', () => {
    const body: number[] = [];
    const distances = [0.01, SCALP_NEAR_M, SCALP_NEAR_M + SCALP_FADE_M / 2, 0.04];
    for (const d of distances) body.push(d, 1, 0);
    // One vertex below the guard near a hair vertex must stay 0.
    body.push(0, 0.9, 0);
    const hair = new Float32Array([0, 1, 0, 0, 0.9, 0]);
    const weights = computeScalpWeights(new Float32Array(body), hair, { style: 'short01' });
    expect(weights[0]).toBe(1);
    expect(weights[1]).toBe(1);
    expect(weights[2]).toBeCloseTo(0.5, 5);
    expect(weights[3]).toBe(0);
    expect(weights[4]).toBe(0);
  });

  test('bald and fedora produce all-zero weights', () => {
    const head = new Float32Array([0, 1, 0, 0, 0.9, 0]);
    const hair = new Float32Array([0, 1, 0.001]);
    for (const style of [null, 'none', 'fedora'] as const) {
      const weights = computeScalpWeights(head, hair, { style });
      expect(Array.from(weights)).toEqual([0, 0]);
    }
  });

  test('cache is per (variant id, style) and reuses the same array', () => {
    const head = new Float32Array([0, 1, 0, 0, 0.9, 0]);
    const hair = new Float32Array([0, 1, 0.001]);
    const a = scalpWeightsFor(3, 'short04', head, hair);
    const b = scalpWeightsFor(3, 'short04', head, hair);
    const c = scalpWeightsFor(4, 'short04', head, hair);
    const d = scalpWeightsFor(3, 'long01', head, hair);
    expect(a).not.toBeNull();
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).not.toBe(d);
    expect(scalpCacheSize()).toBe(3);
    expect(scalpWeightsFor(3, null, head, hair)).toBeNull();
    expect(scalpWeightsFor(3, 'fedora', head, hair)).toBeNull();
    expect(scalpCacheSize()).toBe(3);
  });

  test('tint mixes skin toward darkened hair and saturates the mask', () => {
    const colors = new Float32Array(12);
    fillScalpColors(
      colors,
      { r: 1, g: 0.5, b: 0.25 },
      { r: 0.1, g: 0.05, b: 0.02 },
      new Float32Array([0, 0.8, 0.3]),
      0.8,
    );
    expect([colors[0], colors[1], colors[2]]).toEqual([1, 0.5, 0.25]);
    // 0.8 * gain 1.5 -> saturates to full weight: darkened hair colour.
    expect(colors[4]).toBeCloseTo(0.08, 5);
    expect(colors[5]).toBeCloseTo(0.04, 5);
    expect(colors[6]).toBeCloseTo(0.016, 5);
    // 0.3 * gain 1.5 -> 0.45 blend.
    expect(colors[8]).toBeCloseTo(1 + (0.08 - 1) * 0.45, 5);
    expect(colors[11]).toBe(1);
  });

  test('5k body × 5k hair runs under 50 ms', () => {
    const head = spherePoints(5000, 0.1);
    const hair = spherePoints(5000, 0.105, 0.25);
    // The best of a few runs measures the code, not the other work of the machine.
    let best = Infinity;
    for (let run = 0; run < 5; run++) {
      const started = performance.now();
      const weights = computeScalpWeights(head, hair, { style: 'short04' });
      best = Math.min(best, performance.now() - started);
      expect(weights.length).toBe(5000);
    }
    expect(best).toBeLessThan(50);
  });
});
