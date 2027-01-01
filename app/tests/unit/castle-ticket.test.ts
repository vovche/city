import { expect, test } from 'bun:test';
import {
  createGateMotion,
  gateWish,
  localDay,
  price,
  readTicket,
} from '../../src/game/castle-ticket';
import { LEAF, WICKET } from '../../src/site/castle-gate/plan';

const walk = (out: number, south = -(WICKET.from + WICKET.to) / 2) => ({
  out,
  south,
  inVehicle: false,
});
const car = (out: number, south = 0) => ({ out, south, inVehicle: true });

test('pay the difference once and never downgrade', () => {
  expect(price(null, 'person')).toBe(100);
  expect(price(null, 'vehicle')).toBe(200);
  expect(price('person', 'vehicle')).toBe(100);
  expect(price('person', 'person')).toBeNull();
  expect(price('vehicle', 'person')).toBeNull();
  expect(price('vehicle', 'vehicle')).toBeNull();
});

test('the local calendar rolls over at midnight, including at the end of the year', () => {
  const day = localDay(new Date(2025, 11, 31, 23, 59));
  const next = localDay(new Date(2026, 0, 1));
  expect(day).toBe('2025-12-31');
  expect(next).toBe('2026-01-01');
  for (const kind of ['person', 'vehicle'] as const) {
    const saved = JSON.stringify({ day, kind });
    expect(readTicket(saved, day)).toBe(kind);
    expect(readTicket(saved, next)).toBeNull();
  }
  for (const raw of [
    null,
    '',
    '{',
    'null',
    'true',
    '[]',
    '{}',
    JSON.stringify({ day, kind: 'car' }),
  ])
    expect(readTicket(raw, day)).toBeNull();
});

test('walkers measure from the wicket and can always leave the court', () => {
  expect(gateWish(null, walk(1))).toBeNull();
  expect(gateWish(null, walk(-1))).toBeNull();
  expect(gateWish(null, walk(-1.01))).toBe('wicket');
  expect(gateWish(null, walk(-6.1))).toBeNull();
  for (const ticket of ['person', 'vehicle'] as const) {
    expect(gateWish(ticket, walk(5 - LEAF.inset))).toBe('wicket');
    expect(gateWish(ticket, walk(5.01 - LEAF.inset))).toBeNull();
    expect(gateWish(ticket, walk(2, 4))).toBeNull();
  }
});

test('the court has a wider, deeper free approach for vehicles', () => {
  expect(gateWish(null, car(5))).toBeNull();
  expect(gateWish('person', car(5))).toBeNull();
  // The centre of a short car with its nose against the leaves.
  expect(gateWish('vehicle', car(0.35))).toBe('leaves');
  expect(gateWish('person', car(0.35))).toBeNull();
  expect(gateWish('vehicle', car(13, -6.99))).toBe('leaves');
  expect(gateWish('vehicle', car(13.01))).toBeNull();
  expect(gateWish('vehicle', car(5, 7))).toBeNull();
  expect(gateWish(null, car(-1))).toBe('leaves');
  expect(gateWish(null, car(-15, 8.99))).toBe('leaves');
  expect(gateWish(null, car(-15.01))).toBeNull();
  expect(gateWish(null, car(-7, -9))).toBeNull();
});

test('ease the wicket, hold through the passage, then wait two seconds beyond 1.4 times the reach', () => {
  const m = createGateMotion();
  m.step(0.175, null, walk(-2), false);
  expect(m.state().wicket).toBeCloseTo(0.15625);
  m.step(0.525, null, walk(0), false);
  m.step(3, null, walk(6.99 - LEAF.inset), false);
  expect(m.state().wicket).toBe(1);
  m.step(2, null, walk(7.01 - LEAF.inset), false);
  expect(m.state().wicket).toBe(1);
  m.step(0.35, null, walk(8), false);
  expect(m.state().wicket).toBeCloseTo(0.5);
  m.step(0.35, null, walk(8), false);
  expect(m.state().wicket).toBe(0);
});

test('the leaves stay open through a free exit until beyond the wider band and clear', () => {
  const m = createGateMotion();
  m.step(2.6, null, car(-12), false);
  m.step(5, null, car(-20, 12), false);
  m.step(5, null, car(18, 9), false);
  m.step(2, null, car(19), false);
  m.step(4, null, car(19), true);
  expect(m.state()).toEqual({ leaves: 1, wicket: 0 });
  m.step(1.3, null, car(19), false);
  expect(m.state().leaves).toBeCloseTo(0.5);
  m.step(1.3, null, car(19), false);
  expect(m.state().leaves).toBe(0);
});
