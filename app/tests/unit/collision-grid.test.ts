import { expect, test } from 'bun:test';
import { boxFromPose, createCityCollision } from '../../src/drive/city-collision';

const terrain = {
  x0: -500,
  z0: -500,
  n: 1,
  cell: 1000,
  heights: [
    [0, 0],
    [0, 0],
  ],
};
const parked = (x: number, z: number) => [x, z, 1, 0, 4, 2];

test('distant cars never ask about tile visibility, even with one car in contact', () => {
  const calls: number[] = [];
  let visible = false;
  const cars = [parked(10, 20), parked(50, 20), parked(100, 20)];
  const city = createCityCollision({ terrain, buildings: [], cars }, x => {
    calls.push(x);
    return visible;
  });
  expect(city.collideVehicles(30, 0, 20, 0.3).hit).toBe(false);
  expect(city.nearestParkedCar(30, 20, 3)).toBeNull();
  expect(calls).toEqual([]);

  expect(city.collideVehicles(10, 0, 20, 0.3).hit).toBe(false);
  expect(city.nearestParkedCar(10, 20, 3)).toBeNull();
  expect(calls).toEqual([10, 10]);
  visible = true;
  expect(city.collideVehicles(10, 0, 20, 0.3).hit).toBe(true);
  expect(city.nearestParkedCar(10, 20, 3)?.index).toBe(0);
  expect(new Set(calls)).toEqual(new Set([10]));
});

test('a rotated car reaches across a negative cell corner, then moves or is taken', () => {
  const city = createCityCollision({ terrain, buildings: [], cars: [[-81, -81, 1, 1, 4, 2]] });
  const contact = () => city.collideVehicles(-79.5, 0, -79.5, 0.3).hit;
  expect(contact()).toBe(true);
  expect(city.nearestParkedCar(-79.5, -79.5, 0.3)?.index).toBe(0);
  city.takeParked(0);
  expect(contact()).toBe(false);
  expect(city.nearestParkedCar(-79.5, -79.5, 0.3)).toBeNull();
  city.releaseParked(0);
  expect(contact()).toBe(true);
  city.moveParked(0, 200, 30, 0);
  expect(contact()).toBe(false);
  expect(city.collideVehicles(200, 0, 30, 0.3).hit).toBe(true);
  expect(city.collideCircle(200, 30, 0.3).hit).toBe(true);
});

test('a wider circle and a longer boarding search can reach beyond the padding', () => {
  const city = createCityCollision({ terrain, buildings: [], cars: [parked(85.5, 20)] });
  expect(city.collideCircle(79.9, 20, 3).hit).toBe(false);
  expect(city.collideCircle(79.9, 20, 4)).toEqual({ x: 79.5, z: 20, hit: true });
  expect(city.collideVehicles(79.9, 0, 20, 4)).toEqual({ x: 79.5, z: 20, hit: true });
  expect(city.nearestParkedCar(79.9, 20, 4)?.index).toBe(0);
  expect(city.nearestParkedCar(-90, 20, 174)?.index).toBe(0);
});

test('boarding includes a distance rounded to the limit just across a cell boundary', () => {
  const city = createCityCollision({ terrain, buildings: [], cars: [parked(5, 20)] });
  // The query is in cell -1, but subtracting the car centre rounds the distance to exactly 3 m.
  const across = -Number.EPSILON;
  expect(city.nearestParkedCar(across, 20, 3)?.index).toBe(0);
  expect(city.nearestParkedCar(0, 20, 3)?.index).toBe(0);
  expect(city.nearestParkedCar(-1e-8, 20, 3)).toBeNull();

  city.moveParked(0, 20, 5, 0);
  expect(city.nearestParkedCar(across, 20, 3)).toBeNull();
  expect(city.nearestParkedCar(20, across, 3)?.index).toBe(0);
  expect(city.nearestParkedCar(20, across, 3 - 1e-8)).toBeNull();

  // Dividing this tiny negative coordinate by 80 rounds to -0, but dividing by 8 does not.
  // The first lookup must still cache the cell on the negative side of the boundary.
  city.moveParked(0, -5.05, 20, -Math.PI / 2);
  expect(city.nearestParkedCar(-16 * Number.MIN_VALUE, 20, 0.3)).toBeNull();
  expect(city.nearestParkedCar(-0.1, 20, 3)?.index).toBe(0);
});

test('an exact tie follows the old bucket order, including after a car is shoved', () => {
  const city = createCityCollision({
    terrain,
    buildings: [],
    cars: [parked(78, 20), parked(82, 20)],
  });
  expect(city.nearestParkedCar(80, 20, 0)?.index).toBe(1);
  expect(city.collideVehicles(80, 0, 20, 0.3)).toEqual({ x: 79.7, z: 20, hit: true });
  city.moveParked(0, 400, 20, 0);
  city.moveParked(0, 78, 20, -Math.PI / 2);
  expect(city.nearestParkedCar(80, 20, 0)?.index).toBe(0);
  const ids: number[] = [];
  city.forEachCar(80, 20, 3, (_, i) => ids.push(i));
  expect(ids).toEqual([1, 0]);
});

test('a first push can move the next contact outside the initial cell', () => {
  const city = createCityCollision({
    terrain,
    buildings: [
      [66, 10, 85, 10, 85, 30, 66, 30, 0, 9],
      [84, 10, 91, 10, 91, 30, 84, 30, 0, 9],
    ],
  });
  expect(city.collideCircle(79.9, 20, 0.5)).toEqual({ x: 83.5, z: 20, hit: true });
  city.addSolid(boxFromPose(-120, 0, Math.PI / 4, 4, 1));
  expect(city.collideCircle(-118, 2, 0.3).hit).toBe(true);
});

test('a vehicle push updates the cell for the following live traffic test', () => {
  const city = createCityCollision({ terrain, buildings: [], cars: [[-1, 15, 1, 0, 12, 16]] });
  city.setWalkingVehicles([
    { to: { x: 6, y: 0, z: 15, yaw: 0 }, length: 2, width: 1, height: 1.75 },
  ]);
  expect(city.collideVehicles(-0.1, 0, 15, 0.3).x).toBeCloseTo(5.2, 8);
  expect(city.collideVehicles(-0.1, 5, 15, 0.3).x).toBeCloseTo(5.3, 8);
});

test('a cached miss expires after moving a car inside one cell or adding a solid', () => {
  const city = createCityCollision({ terrain, buildings: [], cars: [parked(10, 20)] });
  const probe = () => city.collideVehicles(55, 0, 20, 0.3).hit;
  expect(probe()).toBe(false);
  expect(city.collideCircle(55, 20, 0.3).hit).toBe(false);
  city.moveParked(0, 55, 20, Math.PI / 2);
  expect(probe()).toBe(true);
  expect(city.collideCircle(55, 20, 0.3).hit).toBe(true);
  expect(city.nearestParkedCar(55, 20, 3)?.index).toBe(0);
  expect(city.collideCar(20, 40, 1.35).hit).toBe(false);
  city.addSolid(boxFromPose(20, 40, 0, 2, 2));
  expect(city.collideCar(20, 40, 1.35).hit).toBe(true);
});

test('probes in one square still use their own position, radius and building corners', () => {
  const city = createCityCollision({
    terrain,
    buildings: [[0, 0, 8, 0, 8, 8, 0, 8, 0, 3]],
    buildingParts: [[0, 0, 0, 8, 0, 0, 8, 0, 8]],
    cars: [parked(20, 20)],
  });
  expect(city.collideCircle(7, 7, 0.3).hit).toBe(false);
  expect(city.collideCircle(3, 3, 0.3).hit).toBe(true);
  expect(city.collideCircle(-0.2, 2, 0.1).hit).toBe(false);
  expect(city.collideCircle(-0.2, 2, 0.3).hit).toBe(true);
  expect(city.collideVehicles(16, 0, 20, 0.3).hit).toBe(false);
  expect(city.nearestParkedCar(16, 20, 2)?.index).toBe(0);
});
