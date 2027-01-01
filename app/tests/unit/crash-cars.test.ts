// Cars that hit cars: contact, momentum, sliding, and the collision boxes that follow them.
import { describe, expect, test } from 'bun:test';
import { boxContact, createContact } from '../../src/destruction/box-contact';
import { createCarContacts, type TrafficHit } from '../../src/destruction/car-contacts';
import { createDrivenBody, moveBody, readDriven } from '../../src/destruction/driven-body';
import { carMass, exchangeMomentum, setMass } from '../../src/destruction/impulse';
import { createShovedCars, type ShovedCarsOptions } from '../../src/destruction/shoved-cars';
import { slideCar } from '../../src/destruction/slide';
import { boxFromPose, createCityCollision } from '../../src/drive/city-collision';
import { hitsPerson, type MovingBody } from '../../src/drive/impact-geometry';
import { createVehicleState } from '../../src/drive/vehicle-dynamics';

const heights = Array.from({ length: 3 }, () => [0, 0, 0]);
const terrain = { x0: -200, z0: -200, cell: 200, n: 2, heights };
/** A parked car 20 m north, nose along the street; optionally a house behind it. */
const city = (buildings: number[][] = []) =>
  createCityCollision({
    terrain,
    buildings,
    cars: [[0, -20, 0, -1, 4.5, 1.8]],
  } as unknown as Parameters<typeof createCityCollision>[0]);

const driver = (x: number, z: number, speed: number) => {
  const me = createDrivenBody(4.5, 1.8);
  const car = createVehicleState(0);
  car.speed = speed;
  readDriven(me, { x, z }, car);
  return me;
};

describe('box contact', () => {
  test('a corner that touches a side finds the face that was hit', () => {
    const contact = createContact();
    const me = boxFromPose(0, 0, 0, 2.25, 0.9);
    const pole = { cx: 0.85, cz: -2.3, ux: 1, uz: 0, vx: 0, vz: 1, hu: 0.1, hv: 0.1 };
    expect(boxContact(me, pole, 0, -10, contact)).toBe(true);
    // Driving north: the pole is met by the bumper although the side of the car is nearer.
    expect(contact.nz).toBeCloseTo(1);
    expect(contact.depth).toBeCloseTo(0.05);
  });

  test('turned boxes that only seem close do not touch', () => {
    const contact = createContact();
    const a = boxFromPose(0, 0, Math.PI / 4, 2.25, 0.9);
    const b = boxFromPose(3, -3, Math.PI / 4, 2.25, 0.9);
    expect(boxContact(a, b, 1, 1, contact)).toBe(false);
  });
});

describe('momentum', () => {
  test('is kept, and the hit car leaves faster than the one that hit it', () => {
    const a = driver(0, 0, 15);
    const b = driver(0, -4.4, 0);
    const contact = createContact();
    expect(boxContact(a.box, b.box, 0, -15, contact)).toBe(true);
    expect(exchangeMomentum(a, b, contact)).toBeCloseTo(15);
    expect(a.vz + b.vz).toBeCloseTo(-15);
    expect(b.vz).toBeLessThan(a.vz);
    expect(a.vz).toBeLessThan(-3);
    expect(Math.abs(b.spin)).toBeLessThan(1e-6);
  });

  test('a blow off the middle spins the other car', () => {
    const a = driver(0.9, 0, 15);
    const b = driver(0, -4.4, 0);
    const contact = createContact();
    boxContact(a.box, b.box, 0, -15, contact);
    exchangeMomentum(a, b, contact);
    // Hit on its right rear corner the nose swings to the left.
    expect(b.spin).toBeGreaterThan(0.3);
  });

  test('a bus barely moves', () => {
    const me = driver(0, 0, 15);
    const bus = driver(0, -8, 0);
    setMass(bus, carMass(11.5, 2.5), 11.5, 2.5);
    bus.box = boxFromPose(0, -8, 0, 5.8, 1.25);
    const contact = createContact();
    boxContact(me.box, bus.box, 0, -15, contact);
    exchangeMomentum(me, bus, contact);
    expect(-bus.vz).toBeLessThan(3.5);
  });
});

describe('a shoved parked car', () => {
  const setup = (buildings?: number[][]) => {
    const collision = city(buildings);
    let seen = true;
    let drawn = 0;
    const shoved = createShovedCars({
      collision,
      draw: () => drawn++,
      inView: () => seen,
      onKnock: () => {},
    });
    const cars = createCarContacts({ collision, shoved, traffic: () => null, onHit: () => {} });
    const me = driver(0, -15.5, 14);
    cars.begin(me.x, me.z, 1);
    for (let i = 0; i < 20 && !drawn; i++) {
      moveBody(me, me.x + me.vx / 60, me.z + me.vz / 60);
      cars.resolve(me, 1 / 60);
      shoved.update(1 / 60, me);
    }
    return { collision, shoved, me, hide: () => (seen = false), drawn: () => drawn };
  };

  test('slides, stops, blocks at its new place and is entered there', () => {
    const { collision, shoved, me, drawn } = setup();
    for (let i = 0; i < 300; i++) shoved.update(1 / 60, me);
    const car = collision.parkedCar(0)!;
    expect(car.z).toBeLessThan(-21);
    expect(car.z).toBeGreaterThan(-60);
    expect(drawn()).toBeGreaterThan(3);
    expect(collision.isClear(car.x, car.z, 1)).toBe(false);
    expect(collision.isClear(0, -17.5, 0.4)).toBe(true);
    expect(collision.nearestParkedCar(car.x, car.z, 1)?.index).toBe(0);
    expect(shoved.get('parked', 0)!.damage).toBeGreaterThan(0.1);
    expect(shoved.get('parked', 0)!.moving).toBe(false);
  });

  test('stops at a house', () => {
    const house = [-10, -30, 10, -30, 10, -26, -10, -26, 0, 5];
    const { collision, shoved, me } = setup([house]);
    for (let i = 0; i < 300; i++) shoved.update(1 / 60, me);
    expect(collision.parkedCar(0)!.z).toBeGreaterThan(-26);
  });

  test('goes home when nobody looks, not before', () => {
    const { collision, shoved, me, hide } = setup();
    for (let i = 0; i < 100; i++) shoved.update(1, { x: 500, z: 500 });
    expect(collision.parkedCar(0)!.z).toBeLessThan(-21);
    hide();
    shoved.update(1, me);
    expect(collision.parkedCar(0)!.z).toBeLessThan(-21);
    shoved.update(1, { x: 500, z: 500 });
    expect(collision.parkedCar(0)!.z).toBe(-20);
    expect(shoved.get('parked', 0)).toBeUndefined();
  });

  test('is forgotten when the player takes it', () => {
    const { collision, shoved, me } = setup();
    collision.takeParked(0);
    shoved.update(1 / 60, me);
    expect(shoved.get('parked', 0)).toBeUndefined();
  });
});

describe('shoved cars and the city around', () => {
  const HILL_M = 20;
  const hill = (cars: number[][]) =>
    createCityCollision({
      terrain: { ...terrain, heights: heights.map(row => row.map(() => HILL_M)) },
      buildings: [],
      cars,
    } as unknown as Parameters<typeof createCityCollision>[0]);
  const open = (collision: ReturnType<typeof hill>, more: Partial<ShovedCarsOptions> = {}) =>
    createShovedCars({
      collision,
      draw: () => {},
      inView: () => false,
      onKnock: () => {},
      ...more,
    });
  const far = { x: 500, z: 500 };
  const NORTH = [0, -1, 4.5, 1.8];

  test('knock over people who stand on a hill, not those under it', () => {
    const collision = hill([[0, -20, ...NORTH]]);
    const shoved = open(collision);
    shoved.wake('parked', 0, collision.parkedCar(0)!.box).vz = -10;
    const hit = { onHill: false, below: false };
    for (let i = 0; i < 120; i++) {
      shoved.update(1 / 60, null);
      shoved.forEachMoving(body => {
        hit.onHill ||= hitsPerson(body, { x: 0, y: HILL_M, z: -25 });
        hit.below ||= hitsPerson(body, { x: 0, y: 0, z: -25 });
      });
    }
    expect(hit).toEqual({ onHill: true, below: false });
  });

  test('are shown to the drivers while they are off their place', () => {
    const collision = hill([[0, -20, ...NORTH]]);
    const shoved = open(collision);
    const seen = (): number[] => {
      const places: number[] = [];
      shoved.forEachDisplaced(car => places.push(car.x, car.z, car.vz, car.length, car.width));
      return places;
    };
    expect(seen()).toEqual([]);
    const car = shoved.wake('parked', 0, collision.parkedCar(0)!.box);
    car.vz = -8;
    shoved.wake('left', 3, boxFromPose(50, 0, 0, 2, 1));
    for (let i = 0; i < 300; i++) shoved.update(1 / 60, null);
    expect(seen()).toEqual([car.x, car.z, 0, 4.5, 1.8]);
    expect(car.z).toBeLessThan(-22);
  });

  test('stay out while another car stands at their home', () => {
    const collision = hill([[0, -20, ...NORTH]]);
    const shoved = open(collision);
    shoved.wake('parked', 0, collision.parkedCar(0)!.box).vz = -10;
    for (let i = 0; i < 4; i++) shoved.update(1, far);
    collision.addRuntime(1, boxFromPose(1, -18, 0.4, 2.2, 0.9));
    for (let i = 0; i < 100; i++) shoved.update(1, far);
    expect(collision.parkedCar(0)!.z).toBeLessThan(-22);
    collision.removeRuntime(1);
    shoved.update(1, far);
    expect(collision.parkedCar(0)!.z).toBe(-20);
  });

  test('do not swap places with one that took their home, and rows that overlap do not count', () => {
    const collision = hill([
      [0, -20, ...NORTH],
      [40, -20, ...NORTH],
      [0, -24, ...NORTH],
    ]);
    const shoved = open(collision);
    shoved.wake('parked', 0, collision.parkedCar(0)!.box).x = 80;
    const other = shoved.wake('parked', 1, collision.parkedCar(1)!.box);
    other.x = 0;
    other.vz = 0.5;
    shoved.update(1 / 60, null);
    for (let i = 0; i < 45; i++) shoved.update(1, far);
    // The second car leaves first, then the first one finds its place free but for the old row.
    expect(collision.parkedCar(1)!.x).toBe(40);
    shoved.update(1, far);
    expect(collision.parkedCar(0)!.x).toBe(0);
  });

  test('a left car keeps the damage it came with', () => {
    const shoved = open(hill([]), { damageOfCar: () => ({ amount: 0.6, x: 0.5, z: 2 }) });
    const box = boxFromPose(0, 0, 0, 2.25, 0.9);
    expect(shoved.wake('left', 1, box)).toMatchObject({ damage: 0.6, dent: { x: 0.5, z: 2 } });
    expect(shoved.wake('parked', 1, box).damage).toBe(0);
  });

  test('a slow push does not move the dent', () => {
    const collision = hill([[0, -20, ...NORTH]]);
    const shoved = open(collision);
    const contacts = createCarContacts({
      collision,
      shoved,
      traffic: () => null,
      onHit: () => {},
    });
    const car = shoved.wake('parked', 0, collision.parkedCar(0)!.box);
    Object.assign(car, { damage: 0.4, dent: { x: -0.7, z: 1 } });
    const push = (speed: number): void => {
      const me = driver(0, car.z + 4.4, speed);
      contacts.begin(me.x, me.z, 1);
      contacts.resolve(me, 1 / 60);
    };
    push(1);
    expect(car).toMatchObject({ damage: 0.4, dent: { x: -0.7, z: 1 } });
    push(9);
    expect(car.damage).toBeGreaterThan(0.4);
    expect(car.dent.z).toBeGreaterThan(2);
  });

  test('crash the traffic they slide into, once', () => {
    const collision = hill([[0, -20, ...NORTH]]);
    const hits: [number, TrafficHit][] = [];
    const pose = { x: 0, y: HILL_M, z: -26, yaw: Math.PI / 2 };
    const body: MovingBody = {
      index: 4,
      from: { ...pose },
      to: { ...pose },
      length: 4.5,
      width: 1.8,
      height: 1.5,
    };
    const shoved = open(collision, { meetTraffic: car => contacts.slideInto(car) });
    const contacts = createCarContacts({
      collision,
      shoved,
      traffic: () => ({
        forEachNearbyCar: (_x, _z, _r, visit) => visit(body),
        crash: (index, hit) => void hits.push([index, hit]),
      }),
      onHit: () => {},
    });
    const car = shoved.wake('parked', 0, collision.parkedCar(0)!.box);
    car.vz = -12;
    for (let i = 0; i < 120; i++) {
      shoved.update(1 / 60, null);
      contacts.tick(1 / 60);
      // The traffic layer moves the wreck.
      Object.assign(body.from, body.to);
      if (hits.length) body.to.z += hits.at(-1)![1].vz / 60;
    }
    expect(hits).toHaveLength(1);
    expect(hits[0]![0]).toBe(4);
    expect(hits[0]![1].vz).toBeLessThan(-3);
    expect(hits[0]![1].damage).toBeGreaterThan(0.1);
    expect(car.damage).toBeGreaterThan(0.1);
  });
});

test('a parked car is found, and blocks, wherever it was pushed to', () => {
  const collision = createCityCollision({
    terrain,
    buildings: [],
    cars: [[0, -20, 0, -1, 4.5, 1.8]],
  } as unknown as Parameters<typeof createCityCollision>[0]);
  const found = (x: number, z: number): number => {
    let count = 0;
    collision.forEachCar(x, z, 1, () => count++);
    return count;
  };
  // Metre by metre through several cells of the grid, along both axes and back.
  const visit = (x: number, z: number): void => {
    collision.moveParked(0, x, z, 0.3);
    expect(found(x, z)).toBe(1);
    expect(collision.isClear(x, z, 0.5)).toBe(false);
    expect(collision.nearestParkedCar(x, z, 1)?.index).toBe(0);
  };
  for (let x = 0; x <= 400; x++) visit(x, -20);
  expect(found(0, -20)).toBe(0);
  for (let z = -20; z <= 400; z += 7) visit(400, z);
  visit(0, -20);
  expect(found(400, 393)).toBe(0);
});

describe('traffic', () => {
  const setup = (speed: number, withCrash = true, wrecked = false, y = 0) => {
    const hits: [number, TrafficHit][] = [];
    const body: MovingBody = {
      index: 7,
      wrecked,
      from: { x: 0, y, z: -4.3, yaw: 0 },
      to: { x: 0, y, z: -4.3, yaw: 0 },
      length: 4.5,
      width: 1.8,
      height: 1.5,
    };
    const collision = city();
    const cars = createCarContacts({
      level: () => 0,
      collision,
      shoved: createShovedCars({
        collision,
        draw: () => {},
        inView: () => true,
        onKnock: () => {},
      }),
      traffic: () => ({
        forEachNearbyCar: (_x, _z, _r, visit) => visit(body),
        ...(withCrash ? { crash: (index, hit) => void hits.push([index, hit]) } : {}),
      }),
      onHit: () => {},
    });
    const me = driver(0, 0, speed);
    const step = (): void => {
      cars.begin(0, 0, 1);
      cars.resolve(me, 1 / 60);
      cars.end();
    };
    step();
    return { me, hits, body, step, cars };
  };

  test('several steps of one frame hit the car once', () => {
    const { me, hits, step } = setup(15);
    moveBody(me, 0, -0.1);
    step();
    expect(hits).toHaveLength(1);
  });

  test('a car that was hit goes on spinning when it is pushed again', () => {
    const { me, hits, step, cars, body } = setup(15);
    cars.tick(1 / 60);
    Object.assign(body.from, body.to);
    Object.assign(body.to, { z: body.to.z - 0.05, yaw: 0.03 });
    moveBody(me, 0, -0.1);
    me.vz = -14;
    step();
    expect(hits).toHaveLength(2);
    expect(hits[1]![1].spin).toBeGreaterThan(0.5);
  });

  test('a hard hit takes the car out of its lane', () => {
    const { me, hits } = setup(15);
    expect(hits).toHaveLength(1);
    expect(hits[0]![0]).toBe(7);
    expect(hits[0]![1].vz).toBeLessThan(-6);
    expect(-me.vz).toBeGreaterThan(3);
  });

  test('a tap leaves a driven car in its lane but moves a wreck', () => {
    const { me, hits } = setup(2.5);
    expect(hits).toHaveLength(0);
    expect(me.vz).toBeGreaterThanOrEqual(0);
    expect(setup(2.5, true, true).hits).toHaveLength(1);
  });

  test('a car on a bridge overhead is not in the way', () => {
    const { me, hits } = setup(15, true, false, 25);
    expect(hits).toHaveLength(0);
    expect(-me.vz).toBeCloseTo(15);
  });

  test('a touch only blocks', () => {
    const { me, hits } = setup(1);
    expect(hits).toHaveLength(0);
    expect(me.vz).toBeGreaterThanOrEqual(0);
    expect(me.z).toBeGreaterThan(0.1);
  });

  test('without a crash the traffic is a wall', () => {
    const { me, hits } = setup(15, false);
    expect(hits).toHaveLength(0);
    expect(me.vz).toBeGreaterThanOrEqual(0);
  });
});

test('a sideways slide stops sooner than a roll', () => {
  const travel = (vx: number, vz: number): number => {
    const car = { x: 0, z: 0, yaw: 0, vx, vz, spin: 0, length: 4, width: 1.8 };
    while (slideCar(car, 1 / 60, null));
    return Math.hypot(car.x, car.z);
  };
  expect(travel(8, 0)).toBeLessThan(travel(0, 8) * 0.7);
});

test('a car pushed under a high bridge stays on its street', () => {
  const collision = createCityCollision({
    terrain,
    buildings: [],
    cars: [[0, -20, 0, -1, 4.5, 1.8]],
    bridges: [[6, -60, -20, 25, 60, -20, 25]],
  } as unknown as Parameters<typeof createCityCollision>[0]);
  const heightAfter = (level: number): number => {
    const cars = createShovedCars({
      collision,
      draw: () => undefined,
      onKnock: () => undefined,
      inView: () => true,
      level: () => level,
    });
    const car = cars.wake('parked', 0, boxFromPose(0, -20, 0, 2.25, 0.9));
    car.vz = -5;
    cars.update(1 / 60, null);
    return car.sweep.to.y;
  };
  expect(heightAfter(0)).toBe(0);
  expect(heightAfter(25)).toBe(25);
});
