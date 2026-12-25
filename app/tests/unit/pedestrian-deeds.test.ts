// Picking a fight with passers-by, and the driver who loses the car.
import { beforeEach, describe, expect, test } from 'bun:test';
import type { CityCollision } from '../../src/drive/city-collision';
import { PEOPLE_VARIANTS } from '../../src/render/avatars/people-variants';
import type { PedestrianSurface } from '../../src/render/pedestrian-network';
import { nearestInFront, nearestOnRay } from '../../src/render/pedestrian-pick';
import { createPedestrianSim, type SimPed } from '../../src/render/pedestrian-sim';
import { besideCar } from '../../src/render/pedestrian-impact';
import { createCombo } from '../../src/app/brawl-combo';

const STEP_S = 1 / 60;
const collision = {
  isClear: () => true,
  collideCircle: (x: number, z: number) => ({ x, z, hit: false }),
  walkHeight: () => 0,
  heightAt: () => 0,
  bounds: () => ({ minX: -500, maxX: 500, minZ: -500, maxZ: 500 }),
} as unknown as CityCollision;
const street = (z: number) => ['residential', [[0, z], [300, z]]]; // prettier-ignore
const surface = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: { x0: -500, z0: -500, cell: 10, n: 100, heights: [] },
  buildings: [],
  roads: [street(0), street(30), street(60)],
  regionRoads: [],
} as unknown as PedestrianSurface;

let sim: ReturnType<typeof createPedestrianSim>;
let blows = 0;
beforeEach(() => {
  blows = 0;
  sim = createPedestrianSim(collision, surface, undefined, undefined, undefined, {
    onBlow: () => void blows++,
  });
  sim.force(48);
  step(1);
});
function step(frames: number): void {
  for (let i = 0; i < frames; i++) sim.update(STEP_S, 150, 80, 0);
}
const category = (ped: SimPed) => PEOPLE_VARIANTS[ped.variantId]!.category;
const people = (...of: string[]): SimPed[] =>
  [...sim.values()].filter(ped => of.includes(category(ped)));
const beside = ({ x, y, z }: SimPed) => ({ x: x + 1, y, z });

describe('a fight', () => {
  test('grown people stagger, fall at the third blow, get up and walk on', () => {
    const [ped] = people('man', 'woman');
    const hero = beside(ped!);
    expect(sim.strike(ped!.id, hero, false)).toBe('staggered');
    expect(ped!.deed?.kind).toBe('stagger');
    step(20);
    expect(sim.strike(ped!.id, hero, false)).toBe('staggered');
    step(20);
    expect(sim.strike(ped!.id, hero, false)).toBe('knocked');
    // Who lies on the ground is left alone.
    expect(sim.strike(ped!.id, hero, true)).toBe('missed');
    step(60 * 20);
    const { deed, x } = sim.get(ped!.id)!;
    expect(deed).toBeNull();
    step(120);
    expect(sim.get(ped!.id)!.x).not.toBe(x);
  });
  test('children, teenagers and old people are never hit: they run off', () => {
    const others = people('girl', 'boy', 'teenGirl', 'teenBoy', 'oldMan', 'oldWoman');
    expect(others.length).toBeGreaterThan(5);
    for (const ped of others) {
      if (ped.hurryS > 0) continue;
      const { x } = ped;
      expect(sim.strike(ped.id, beside(ped), true)).toBe('dodged');
      expect(ped.deed).toBeNull();
      step(20);
      expect(Math.abs(ped.x - x)).toBeGreaterThan(0.5);
    }
  });
  test('some hit back while the player is near, and nobody follows for ever', () => {
    for (const ped of people('man', 'woman')) {
      if (ped.deed || ped.hurryS > 0) continue;
      sim.setHero(beside(ped));
      sim.strike(ped.id, beside(ped), false);
      step(60 * 8);
      if (blows > 0) break;
    }
    expect(blows).toBeGreaterThan(0);
    sim.setHero(null);
    step(60 * 20);
    expect([...sim.values()].every(ped => ped.deed === null)).toBe(true);
  });
  test('the friend of somebody who is hit runs away', () => {
    const ped = people('man', 'woman').find(who => who.mood.company !== 'none')!;
    const friend = sim.get(ped.mood.partner)!;
    sim.strike(ped.id, beside(ped), false);
    expect(friend.hurryS).toBeGreaterThan(0);
  });
});

describe('whom the player means', () => {
  test('the one on the line of sight, on the same floor and within reach', () => {
    const [ped] = people('man', 'woman');
    const from = { x: ped!.x, y: ped!.y, z: ped!.z + 3 };
    const sight = { ...from, y: from.y + 1.5, dx: 0, dy: -0.15, dz: -Math.sqrt(1 - 0.15 ** 2) };
    expect(nearestOnRay([ped!], sight, from, 5)).toMatchObject({ id: ped!.id, rough: true });
    expect(nearestOnRay([ped!], sight, from, 2)).toBeNull();
    expect(nearestOnRay([ped!], sight, { ...from, y: from.y - 4 }, 5)).toBeNull();
    expect(nearestInFront([ped!], from, 0, 4)?.id).toBe(ped!.id);
    expect(nearestInFront([ped!], from, Math.PI, 4)).toBeNull();
  });
  test('clicks go through a row of blows that ends with a heavy one', () => {
    const combo = createCombo();
    const heavy = Array.from({ length: 12 }, () => combo.next(0.1).heavy);
    expect(heavy).toEqual(heavy.map((_, i) => i % 3 === 2));
    combo.next(0.1);
    // After a rest it starts again.
    expect([combo.next(9), combo.next(0.1), combo.next(0.1)].map(b => b.heavy)).toEqual([false, false, true]); // prettier-ignore
  });
});

describe('the driver of a taken car', () => {
  test('is grown, stays in the hands of the scene, and then goes to the pavement', () => {
    const before = sim.count();
    const guest = sim.addDriver(7, 150, 0)!;
    const ped = sim.get(guest.id)!;
    expect(['man', 'woman']).toContain(category(ped));
    guest.hold({ x: 150, y: 0, z: 0, yaw: 1 }, 'carjack_npc', 3);
    step(30);
    expect(ped).toMatchObject({ x: 150, z: 0 });
    expect(sim.strike(guest.id, beside(ped), true)).toBe('missed');
    guest.release(null, true);
    expect(ped.deed?.kind).toBe('scold');
    step(60 * 12);
    expect(Math.abs(ped.z)).toBeGreaterThan(2);
    expect(sim.count()).toBeGreaterThanOrEqual(before);
  });
  test('goes round the car that stands there', () => {
    const pose = { x: 0, y: 0, z: 0, yaw: 0 };
    const car = { from: pose, to: pose, length: 4, width: 1.7, height: 1.4 };
    const at = besideCar(car, { x: -0.6, z: 0.5 }, 0.1);
    expect(at.x).toBeLessThan(-0.85);
    expect(at.z).toBeGreaterThan(0.5);
    expect(besideCar(car, { x: -2, z: 0 }, 0.1)).toEqual({ x: -2, z: 0 });
  });
});
