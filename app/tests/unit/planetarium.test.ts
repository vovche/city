import { describe, expect, test } from 'bun:test';
import { OKHTYRKA_ORIGIN } from '../../src/app/geo';
import type { PlayerInput } from '../../src/game/state';
import { angleBetween, figuresAt } from '../../src/site/planetarium/figures';
import {
  BODY_M,
  cameraMayBe,
  DOME,
  fromMiddle,
  INSIDE,
  inHall,
  mayStand,
  MIDDLE_V,
  SEATS,
  seatNear,
  standOf,
  STREET,
  toLocal,
  toWorld,
  yawOf,
} from '../../src/site/planetarium/plan';
import { createShow } from '../../src/site/planetarium/show';
import { createPlanetariumWalker } from '../../src/site/planetarium/walker';
import { okhtyrkaTime } from '../../src/sky/sky-time';

const RAD = Math.PI / 180;
const months = Array.from({ length: 12 }, (_, i) => okhtyrkaTime(2026, i + 1, 15, 22));
const input = (forward: number, yaw: number): PlayerInput =>
  ({ forward, strafe: 0, yaw, pitch: 0, buttons: 0, seq: 1 }) as PlayerInput;

const STEP = 0.1;
const key = (u: number, v: number): string => `${Math.round(u / STEP)},${Math.round(v / STEP)}`;
/** Every cell of a grid that can be walked to from inside the door. */
function reachable(): Set<string> {
  const seen = new Set([key(INSIDE.u, INSIDE.v)]);
  const todo: [number, number][] = [[INSIDE.u, INSIDE.v]];
  while (todo.length) {
    const [u, v] = todo.pop()!;
    for (const [du, dv] of [
      [STEP, 0],
      [-STEP, 0],
      [0, STEP],
      [0, -STEP],
    ] as const) {
      const [a, b] = [u + du, v + dv];
      if (seen.has(key(a, b)) || !mayStand(a, b)) continue;
      seen.add(key(a, b));
      todo.push([a, b]);
    }
  }
  return seen;
}

describe('planetarium plan', () => {
  test('world and plan metres turn into each other', () => {
    const at = toWorld(3, 7);
    expect(toLocal(at.x, at.z).u).toBeCloseTo(3);
    expect(toLocal(at.x, at.z).v).toBeCloseTo(7);
  });

  test('the door is the one of the model: on its wall, left of the sign that looks west', () => {
    const middle = toWorld(0, MIDDLE_V);
    const door = toWorld(0, 0);
    expect(door.x).toBeLessThan(middle.x - 7);
    expect(door.z).toBeLessThan(middle.z - 3);
    expect(fromMiddle(STREET.u, STREET.v)).toBeGreaterThan(8.3 + BODY_M);
  });

  test('every seat and the way out can be walked to, walls cannot be walked through', () => {
    const cells = reachable();
    for (const seat of SEATS) {
      const { u, v } = standOf(seat);
      expect(mayStand(u, v)).toBe(true);
      const near = [-1, 0, 1].some(i =>
        [-1, 0, 1].some(j => cells.has(key(u + i * STEP, v + j * STEP))),
      );
      expect(near).toBe(true);
    }
    expect(mayStand(0, -0.5)).toBe(true);
    for (const cell of cells) {
      const [u, v] = cell.split(',').map(n => Number(n) * STEP) as [number, number];
      if (fromMiddle(u, v) > 8) expect(Math.abs(u)).toBeLessThan(0.85);
    }
  });

  test('the camera stays under the dome and out of the walls', () => {
    expect(cameraMayBe(0, MIDDLE_V, DOME.height + DOME.radius - 0.3)).toBe(true);
    expect(cameraMayBe(0, MIDDLE_V, DOME.height + DOME.radius)).toBe(false);
    expect(cameraMayBe(5, MIDDLE_V, 5.5)).toBe(false);
    expect(cameraMayBe(5.8, MIDDLE_V, 1)).toBe(false);
    expect(cameraMayBe(7, MIDDLE_V, 1)).toBe(true);
  });
});

describe('planetarium walker', () => {
  test('from the door straight into the hall, into a seat, up and out again', () => {
    const seats: boolean[] = [];
    const walker = createPlanetariumWalker(10, on => seats.push(on));
    walker.place(INSIDE.u, INSIDE.v, INSIDE.yaw);
    expect(walker.sit()).toBe(false);
    const go = (yaw: number, s: number): void => {
      for (let t = 0; t < s; t += 1 / 30) walker.step(input(1, yaw), 1 / 30);
    };
    go(yawOf(0, 1), 1.4);
    let at = toLocal(walker.get().x, walker.get().z);
    expect(inHall(at.u, at.v)).toBe(true);
    expect(seatNear(at.u, at.v)).toBeGreaterThanOrEqual(0);
    expect(walker.sit()).toBe(true);
    expect(walker.seated()).toBe(true);
    // The head turns in the seat, a step gets up.
    walker.step(input(0, 2), 1 / 30);
    expect(walker.get().yaw).toBe(2);
    expect(walker.seated()).toBe(true);
    walker.step(input(1, 0), 1 / 30);
    expect(walker.seated()).toBe(false);
    expect(seats).toEqual([true, false]);
    walker.place(0, 3.2, 0);
    go(yawOf(0, -1), 2);
    at = toLocal(walker.get().x, walker.get().z);
    expect(at.v).toBeLessThan(-0.45);
  });
});

describe('planetarium show', () => {
  test('all year: the Plough, the Pole Star in the north, and figures well over the horizon', () => {
    for (const when of months) {
      const figures = figuresAt(when);
      expect(figures.length).toBeGreaterThanOrEqual(5);
      expect(figures.length).toBeLessThanOrEqual(7);
      expect(figures[0]!.title).toBe('Великий Віз');
      const pole = figures[1]!.aim;
      expect(Math.asin(pole[1]) / RAD).toBeCloseTo(OKHTYRKA_ORIGIN.lat, -0.3);
      expect(pole[2]).toBeLessThan(-0.6);
      for (const figure of figures)
        for (const point of figure.paths.flat())
          expect(Math.asin(point[1]) / RAD).toBeGreaterThan(8);
    }
  });

  test('winter has Orion, summer the Lyre and the Swan', () => {
    const titles = (month: number) => figuresAt(months[month - 1]!).map(f => f.title);
    expect(titles(1)).toContain('Оріон');
    expect(titles(1)).not.toContain('Ліра');
    expect(titles(7)).toContain('Ліра');
    expect(titles(7)).toContain('Лебідь');
    expect(titles(7)).not.toContain('Оріон');
  });

  test('five times the way from Merak to Dubhe leads to the Pole Star', () => {
    const [merak, dubhe, pole] = figuresAt(months[0]!)[1]!.paths[0]!;
    const ratio = angleBetween(dubhe!, pole!) / angleBetween(merak!, dubhe!);
    expect(ratio).toBeGreaterThan(4.8);
    expect(ratio).toBeLessThan(5.6);
  });

  test('a figure is found by resting the pointer on it, or shown by the key', () => {
    const figures = figuresAt(months[0]!);
    const show = createShow(figures, '15 січня');
    expect(show.look(figures[1]!.aim, 1)).toBe(false);
    expect(show.look(figures[0]!.aim, 0.3)).toBe(false);
    expect(show.brightness(0)).toBe(0);
    expect(show.look(figures[0]!.aim, 0.3)).toBe(true);
    expect(show.brightness(0)).toBe(1);
    expect(show.caption().action).toBe('наступне');
    expect(show.advance()).toBeNull();
    // Merak and Dubhe keep their names: the way to the Pole Star starts there.
    expect(show.named(0)).toBe(true);
    expect(show.named(1)).toBe(false);
    expect(show.advance()).toEqual(figures[1]!.aim);
    for (let i = 2; i < figures.length; i++) {
      show.advance();
      show.advance();
    }
    show.advance();
    expect(show.caption().title).toContain('15 січня');
    expect(figures.every((_, i) => show.named(i))).toBe(true);
    show.advance();
    expect(show.caption().title).toContain('Великий Віз');
  });
});
