import { describe, expect, test } from 'bun:test';
import { createPanic, PANIC_CALM_S, PANIC_RADIUS_M } from '../../src/police/panic';
import { panicStep } from '../../src/render/pedestrian-panic';
import type { SimPed } from '../../src/render/pedestrian-sim';

const person = (id: number, x = 0): SimPed =>
  ({
    id,
    x,
    z: 0,
    laneX: 1,
    laneZ: 0,
    dir: 1,
    hurryS: 0,
    deed: null,
    mood: {},
  }) as unknown as SimPed;

describe('panic', () => {
  test('lasts while shots are fired and a while after', () => {
    const panic = createPanic();
    expect(panic.step(1)).toBeNull();
    panic.shot(3, 4);
    expect(panic.step(PANIC_CALM_S - 1)).toEqual({ x: 3, z: 4 });
    expect(panic.step(2)).toBeNull();
  });

  test('children run, grown people run or squat, far ones do not care, all calm down', () => {
    const shot = { x: -5, z: 0 };
    const grown = Array.from({ length: 40 }, (_, id) => person(id));
    for (const ped of grown) panicStep(ped, 'man', shot);
    expect(grown.some(ped => ped.deed?.kind === 'cower')).toBe(true);
    expect(grown.some(ped => ped.hurryS > 0)).toBe(true);
    const children = Array.from({ length: 40 }, (_, id) => person(id));
    for (const ped of children) panicStep(ped, 'boy' as never, shot);
    expect(children.every(ped => ped.hurryS > 0 && !ped.deed)).toBe(true);
    const far = person(1, PANIC_RADIUS_M + 10);
    panicStep(far, 'boy' as never, shot);
    expect(far.hurryS).toBe(0);
    for (const ped of grown) panicStep(ped, 'man', null);
    expect(grown.every(ped => ped.deed === null)).toBe(true);
  });
});
