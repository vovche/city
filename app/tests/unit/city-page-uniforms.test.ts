import { expect, test } from 'bun:test';
import { pageAtEye, placePage } from '../../src/render/city/page-uniforms';

test('one page upload keeps the fine grid, frame numbers and first look across cameras', () => {
  const frames = Float32Array.of(12, 72, 0.125, 0, 0, 0, 0, 0, 1024, -1500, 0.5, 0, 0, 0, 0, 0);
  const page = placePage({ bounds: [-20, 40, 44, 104], frames, fineSteps: 32 }, 183);
  const a = pageAtEye(page, [5, 12, 80]);
  expect(a).toEqual(
    Float32Array.of(
      7,
      -12,
      -8,
      183,
      16,
      1 / 32,
      12,
      72,
      0,
      0,
      0.125,
      0,
      0,
      0,
      0,
      0,
      1012,
      -1572,
      0.5,
      0,
    ),
  );
  const rest = a.slice(3);
  const b = pageAtEye(page, [40, -2, 0]);
  expect(b).toBe(a);
  expect([...b.slice(0, 3)]).toEqual([-28, 2, 72]);
  expect(b.slice(3)).toEqual(rest);
  expect(frames[8]).toBe(1024);
});

test('far tiles subtract the eye before rounding, even without larger frames', () => {
  const x = 84000.0003;
  const page = placePage(
    { bounds: [x - 64, -64, x + 64, 64], frames: new Float32Array(64), fineSteps: 64 },
    0,
  );
  const values = pageAtEye(page, [84000, 4, 17]);
  expect(values).toHaveLength(8);
  expect(values[0]).toBeCloseTo(0.0003, 8);
  expect(values[6]).toBe(84000);
});
