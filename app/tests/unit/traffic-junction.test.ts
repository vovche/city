import { expect, test } from 'bun:test';
import { createTrafficCar, NO_BLOCKER } from '../../src/traffic/traffic-car';
import { readJunction } from '../../src/traffic/traffic-junction';
import { RIBBON_STEP_M } from '../../src/traffic/traffic-ribbon';

function approach(edge: number, hx: number, hz: number, rank = 2) {
  const car = createTrafficCar(edge, 0);
  car.active = true;
  car.travel = 4;
  car.route.junctionEnd = 1;
  Object.assign(car.route.junctions[0]!, { enter: 9, exit: 18, zone: 0, edge, rank, signal: 0 });
  for (let i = 0; i < 20; i++) {
    const d = (i - 9) * RIBBON_STEP_M;
    car.ribbon.push(hx * d, hz * d, hx, hz, 10, 5);
  }
  return car;
}

test('equal streets give way to the right even when the car on the left arrived first', () => {
  const north = approach(0, 0, -1);
  const west = approach(1, -1, 0);
  west.arrival = 1;
  const cars = [north, west];
  const out = { room: 0, yieldTo: NO_BLOCKER };
  readJunction(cars, 0, 2, NO_BLOCKER, Infinity, out);
  expect(out.yieldTo).toBe(1);
  readJunction(cars, 1, 2, NO_BLOCKER, Infinity, out);
  expect(out.yieldTo).toBe(NO_BLOCKER);
  north.route.junctions[0]!.rank = 3;
  readJunction(cars, 1, 2, NO_BLOCKER, Infinity, out);
  expect(out.yieldTo).toBe(0);
});

test('a long wait does not open a blocked exit', () => {
  const car = approach(0, 0, -1);
  car.wait = 20;
  const out = { room: 0, yieldTo: NO_BLOCKER };
  readJunction([car], 0, 21, 1, 19, out);
  expect(out.yieldTo).toBe(1);
  expect(out.room).toBeLessThan(3);
  readJunction([car], 0, 22, 1, 30, out);
  expect(out.room).toBe(Infinity);
});
