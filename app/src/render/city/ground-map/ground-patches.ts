// Areas of the map with a use of their own: schools, markets, playgrounds. Pure.
import { CHANNEL, EARTH, HARD, type Channel } from './cover-kinds';
import { chance, insidePolygon } from './plan-math';
import type { Ground, YardPlan } from './plan-types';
import type { TownIndex } from './town-index';

const TREE_STEP_M = 6;

interface Use {
  channel: Channel;
  kind: number;
  weight: number;
}
/** What covers the whole area; schools and orchards stay grass and get more than one patch. */
const WHOLE: Readonly<Record<string, Use>> = {
  playground: { channel: CHANNEL.earth, kind: EARTH.sand, weight: 0.95 },
  sand: { channel: CHANNEL.earth, kind: EARTH.sand, weight: 1 },
  market: { channel: CHANNEL.hard, kind: HARD.asphalt, weight: 0.95 },
  parking: { channel: CHANNEL.hard, kind: HARD.gravel, weight: 0.95 },
  garages: { channel: CHANNEL.earth, kind: EARTH.gravelly, weight: 0.95 },
  farmyard: { channel: CHANNEL.earth, kind: EARTH.gravelly, weight: 0.75 },
};

export interface GroundArea extends Ground {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export function measureGround(ground: Ground): GroundArea {
  const box = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
  for (let i = 0; i + 1 < ground.points.length; i += 2) {
    box.x0 = Math.min(box.x0, ground.points[i]!);
    box.x1 = Math.max(box.x1, ground.points[i]!);
    box.z0 = Math.min(box.z0, ground.points[i + 1]!);
    box.z1 = Math.max(box.z1, ground.points[i + 1]!);
  }
  return { ...ground, ...box };
}

export function layGround(town: TownIndex, area: GroundArea, plan: YardPlan): void {
  const { kind, points, x0, z0, x1, z1 } = area;
  const seed = Math.floor(chance(Math.round(x0), Math.round(z0)) * 65536);
  const middle = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
  const whole = WHOLE[kind];
  if (whole) {
    plan.patches.push({
      ...middle,
      ux: 1,
      uz: 0,
      halfU: (x1 - x0) / 2,
      halfV: (z1 - z0) / 2,
      round: 0,
      points,
      ...whole,
      turned: false,
      seed: seed & 255,
    });
    return;
  }
  if (kind === 'orchard') {
    for (let x = x0 + 2; x < x1; x += TREE_STEP_M)
      for (let z = z0 + 2; z < z1; z += TREE_STEP_M)
        if (insidePolygon(points, x, z))
          plan.spots.push({ kind: 'fruit_tree', x, z, yaw: chance(seed, x + z) * 6, seed: 0 });
    return;
  }
  if (kind === 'kindergarten') {
    // A shaded place with sand for every group, around the house.
    const [cx, cz] = [middle.x, middle.z];
    const steps = 8;
    for (let n = 0; n < steps; n++) {
      const luck = (which: number): number => chance(seed + n, which);
      const angle = ((n + 0.5 * luck(1)) / steps) * 2 * Math.PI;
      const reach = Math.hypot(x1 - x0, z1 - z0) / 2 + 2 + 5 * luck(2);
      const size = 0.75 + 0.5 * luck(3);
      const long = 1 + 0.6 * luck(4);
      const place = { x: cx + Math.cos(angle) * reach, z: cz + Math.sin(angle) * reach };
      if (town.roomAt(place.x, place.z, 8) < 6) continue;
      if ((town.roadAt(place.x, place.z)?.distance ?? 99) < 8) continue;
      const turn = { ux: Math.cos(angle), uz: Math.sin(angle), turned: false };
      for (const [half, use, weight] of [
        [6.2, EARTH.soil, 0.62],
        [2.3, EARTH.sand, 1],
      ] as const)
        plan.patches.push({
          ...place,
          ...turn,
          halfU: half * size,
          halfV: half * size * long,
          round: half * size * 0.7,
          channel: CHANNEL.earth,
          weight,
          kind: use,
          seed: seed & 255,
        });
      plan.spots.push({
        kind: n % 2 ? 'swing' : 'sandbox',
        ...place,
        yaw: Math.atan2(place.x - cx, place.z - cz),
        seed: n,
      });
    }
    return;
  }
  if (kind !== 'school') return;
  // The paved yard lies along the long walls of the school, worn grass around it.
  for (const house of town.housesWithin(x0, z0, x1, z1)) {
    if (house.areaM2 < 250 || !insidePolygon(points, house.x, house.z)) continue;
    for (const [out, channel, use, weight] of [
      [15, CHANNEL.earth, EARTH.soil, 0.5],
      [9, CHANNEL.hard, HARD.asphalt, 1],
    ] as const)
      plan.patches.push({
        x: house.x,
        z: house.z,
        ux: house.ux,
        uz: house.uz,
        halfU: house.halfLong + out * 0.5,
        halfV: house.halfShort + out,
        round: 1,
        channel,
        weight,
        kind: use,
        turned: false,
        seed: seed & 255,
      });
  }
}
