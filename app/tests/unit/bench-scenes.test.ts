import { expect, test } from 'bun:test';
import { COURSE } from '../../src/benchmark/course';
import { summarise } from '../../src/benchmark/metrics';
import { checkCourse } from '../../tools/bench-scenes';

function report() {
  const chapters = COURSE.map(([, name, seconds]) => {
    const times = Array<number>(seconds * 50).fill(20);
    return { name, times };
  });
  return {
    version: 1,
    mode: 'full',
    results: chapters.map(({ name, times }) => ({ name, ...summarise(times), preRoll: 1400 })),
    total: summarise(chapters.flatMap(({ times }) => times)),
    loadMs: 2000,
    size: '1280 × 720',
    quality: 'high',
    backend: 'WebGL',
    pages: true,
  };
}

test('the scene runner accepts a complete report and detects a different setup', () => {
  const data = report();
  expect(() => checkCourse(data)).not.toThrow();
  for (const change of [
    { version: 2 },
    { mode: 'chase' },
    { results: data.results.slice(1) },
    { size: '640 × 360' },
    { quality: 'medium' },
    { backend: 'WebGPU' },
    { pages: false },
  ])
    expect(() => checkCourse({ ...data, ...change })).toThrow();
});

test('missing time, incorrect order and mismatched frame totals invalidate the run', () => {
  const data = report();
  const first = data.results[0]!;
  first.ms -= 100;
  expect(() => checkCourse(data)).toThrow('Incomplete scene');
  first.ms += 100;
  data.results.reverse();
  expect(() => checkCourse(data)).toThrow('Incomplete scene');
  data.results.reverse();
  data.total.frames++;
  expect(() => checkCourse(data)).toThrow('Invalid frame totals');
});
