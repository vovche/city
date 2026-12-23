// City pedestrian core: sidewalk offset lanes, density targets, deterministic
// player body variants, NPC looks and the pure simulation stress seam.
import { describe, expect, test } from 'bun:test';
import { hashBodyId, playerBodyVariant } from '../../src/render/avatars/people-bodies';
import { npcAppearanceFor } from '../../src/render/avatars/people-looks';
import { PEOPLE_VARIANTS } from '../../src/render/avatars/people-variants';
import type { CityCollision } from '../../src/drive/city-collision';
import type { PedestrianSurface } from '../../src/render/pedestrian-network';
import {
  buildSidewalkNetwork,
  densityNear,
  isCarriagewayPoint,
  isSidewalkPoint,
  MIN_PEDESTRIANS,
  MAX_PEDESTRIANS,
  pedestrianGroundY,
  samplePath,
  sidewalkCandidates,
  targetPedestrianCount,
} from '../../src/render/pedestrian-network';
import { classifyGroundLabel } from '../../src/render/pedestrian-ground';
import { createPedestrianSim } from '../../src/render/pedestrian-sim';
import { buildForcedSidewalkPool } from '../../src/render/pedestrian-spawn';

function streetSurface(): PedestrianSurface {
  return {
    spawn: { x: 0, z: 0, yaw: 0 },
    terrain: { x0: -500, z0: -500, cell: 10, n: 100, heights: [] },
    buildings: [],
    roads: [
      [
        'residential',
        [
          [0, 0],
          [100, 0],
        ],
      ],
    ] as [string, number[][]][],
    regionRoads: [],
  } as unknown as PedestrianSurface;
}

describe('sidewalk network', () => {
  test('offsets road centrelines into both sidewalk lanes', () => {
    const net = buildSidewalkNetwork(streetSurface());
    expect(net.paths.length).toBe(1 + 1); // one road, two sides; region lanes absent
  });

  test('samples arc positions and tangents along the offset lane', () => {
    const net = buildSidewalkNetwork(streetSurface());
    expect(net.paths.length).toBeGreaterThan(0);
    for (const path of net.paths) {
      expect(path.total).toBeCloseTo(100, 1);
      const [x, z, tx, tz] = samplePath(path, 40);
      expect(x).toBeCloseTo(40, 1);
      expect(Math.abs(z)).toBeCloseTo(4.5, 1);
      expect(tx).toBeCloseTo(1, 3);
      expect(tz).toBeCloseTo(0, 3);
    }
  });

  test('rejects carriageway points and accepts offsets beyond half width', () => {
    const surface = streetSurface();
    expect(isCarriagewayPoint(surface, 50, 0)).toBe(true);
    expect(isCarriagewayPoint(surface, 50, 2.5)).toBe(true);
    expect(isCarriagewayPoint(surface, 50, 4.5)).toBe(false);
    const net = buildSidewalkNetwork(surface);
    expect(isSidewalkPoint(net, 50, 0)).toBe(false);
    expect(isSidewalkPoint(net, 50, 4.5)).toBe(true);
    expect(isSidewalkPoint(net, 50, -4.5)).toBe(true);
    const cands = sidewalkCandidates(net, 50, 0, 10, 40);
    expect(cands.some(c => Math.abs(Math.abs(c.z) - 4.5) < 0.01)).toBe(true);
    expect(isSidewalkPoint(net, 50, 4.5, () => false)).toBe(false);
    expect(isSidewalkPoint(net, 50, 4.5, () => true)).toBe(true);
  });

  test('uses road width/lanes metadata for the sidewalk offset', () => {
    const wide = {
      ...streetSurface(),
      roads: [
        [
          'residential',
          [
            [0, 0],
            [100, 0],
          ],
          { widthM: 11 },
        ],
      ],
    } as unknown as PedestrianSurface;
    expect(isCarriagewayPoint(wide, 50, 5.4)).toBe(true);
    expect(isCarriagewayPoint(wide, 50, 7.5)).toBe(false);
    const net = buildSidewalkNetwork(wide);
    expect(net.paths.length).toBe(2);
    for (const path of net.paths) {
      const [, z] = samplePath(path, 40);
      expect(Math.abs(z)).toBeCloseTo(5.5 + 1.5, 1);
    }
    const laned = {
      ...streetSurface(),
      roads: [
        [
          'primary',
          [
            [0, 0],
            [100, 0],
          ],
          { lanes: 4 },
        ],
      ],
    } as unknown as PedestrianSurface;
    expect(isCarriagewayPoint(laned, 50, 6.4)).toBe(true);
    const laneNet = buildSidewalkNetwork(laned);
    for (const path of laneNet.paths) {
      const [, z] = samplePath(path, 40);
      expect(Math.abs(z)).toBeCloseTo(4 * 3.25 * 0.5 + 1.5, 1);
    }
  });

  test('prefers explicit footway and pedestrian ways over road offsets', () => {
    const surface = streetSurface();
    surface.footways = [
      [
        'footway',
        [
          [0, 20],
          [100, 20],
        ],
      ],
    ];
    const net = buildSidewalkNetwork(surface);
    expect(net.paths.length).toBe(3);
    const foot = net.paths.find(p => p.kind === 'footway');
    expect(foot).toBeDefined();
    expect(foot!.zs.every(z => Math.abs(z - 20) < 1e-6)).toBe(true);
    const pedestrian = {
      ...streetSurface(),
      roads: [
        [
          'pedestrian',
          [
            [0, 30],
            [100, 30],
          ],
        ],
      ],
    } as unknown as PedestrianSurface;
    const pedNet = buildSidewalkNetwork(pedestrian);
    expect(pedNet.paths.length).toBe(1);
    expect(pedNet.paths[0]!.zs.every(z => Math.abs(z - 30) < 1e-6)).toBe(true);
  });

  test('classifies ground materials into walkable, blocked and other', () => {
    expect(classifyGroundLabel('outdoor-batch/[ground:asphalt-plain]/asphalt_plain/x')).toBe(
      'blocked',
    );
    expect(classifyGroundLabel('road_major')).toBe('blocked');
    expect(classifyGroundLabel('yard_asphalt')).toBe('blocked');
    expect(classifyGroundLabel('outdoor-batch/[ground:paving]/sidewalk/x')).toBe('walkable');
    expect(classifyGroundLabel('path')).toBe('walkable');
    expect(classifyGroundLabel('terrain')).toBe('other');
  });

  test('candidate ring respects the requested annulus', () => {
    const net = buildSidewalkNetwork(streetSurface());
    const candidates = sidewalkCandidates(net, 50, 0, 10, 40);
    expect(candidates.length).toBeGreaterThan(0);
    for (const cand of candidates) {
      expect(cand.dist).toBeGreaterThanOrEqual(10);
      expect(cand.dist).toBeLessThanOrEqual(40);
      expect(Math.abs(cand.z)).toBeCloseTo(4.5, 1);
    }
  });

  test('density counts building centres and scales the pedestrian target', () => {
    const surface = streetSurface();
    surface.buildings = Array.from({ length: 120 }, (_, i) => {
      const x = (i % 12) * 15;
      const z = Math.floor(i / 12) * 15;
      return [x, z, x + 8, z, x + 8, z + 8, x, z + 8, 0, 6];
    });
    const net = buildSidewalkNetwork(surface);
    expect(densityNear(net, 50, 30)).toBe(120);
    expect(densityNear(net, 4000, 4000)).toBe(0);
    expect(targetPedestrianCount(0)).toBe(MIN_PEDESTRIANS);
    expect(targetPedestrianCount(120)).toBe(MAX_PEDESTRIANS);
    expect(pedestrianGroundY(() => 3.5, 0, 0)).toBeCloseTo(3.62, 3);
  });
});

describe('pedestrian simulation', () => {
  test('spawns by density, stays deterministic and walks along lanes', () => {
    const collision = {
      walkHeight: () => 0,
      isClear: () => true,
    } as unknown as CityCollision;
    const sim = createPedestrianSim(collision, streetSurface());
    sim.update(0.016, 50, 0, 0);
    expect(sim.count()).toBe(MIN_PEDESTRIANS);
    const before = [...sim.values()].map(p => [p.id, p.variantId, p.look] as const);
    expect(new Set(before.map(p => `${p[1]}:${p[2]}`)).size).toBe(before.length);
    const first = [...sim.values()][0]!;
    const x0 = first.x;
    sim.update(0.5, 50, 0, 0);
    expect(Math.abs(first.x - x0)).toBeGreaterThan(0.05);
    sim.dispose();
  });

  test('pedestrian soles sit above the ray-picked road surface, not the DEM', () => {
    const collision = {
      walkHeight: () => 0,
      isClear: () => true,
    } as unknown as CityCollision;
    const raised = createPedestrianSim(collision, streetSurface(), undefined, () => 0.45);
    raised.update(0.016, 50, 0, 0);
    expect(raised.count()).toBeGreaterThan(0);
    for (const ped of raised.values()) expect(ped.y).toBeGreaterThanOrEqual(0.45);
    raised.dispose();
    const fallback = createPedestrianSim(collision, streetSurface(), undefined, () => null);
    fallback.update(0.016, 50, 0, 0);
    expect(fallback.count()).toBeGreaterThan(0);
    for (const ped of fallback.values()) expect(ped.y).toBeGreaterThan(0.1);
    fallback.dispose();
  });

  test('forced pool and ground probe drop points off sidewalks', () => {
    const net = buildSidewalkNetwork(streetSurface());
    const all = buildForcedSidewalkPool(net, { x: 50, z: 0, yaw: 0 });
    expect(all.length).toBeGreaterThanOrEqual(30);
    for (const p of all) expect(p.z).toBeLessThan(0);
    const filtered = buildForcedSidewalkPool(net, { x: 50, z: 0, yaw: 0 }, x => x < 55);
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.length).toBeLessThan(all.length);
    for (const p of filtered) expect(p.x).toBeLessThan(55);

    const collision = {
      walkHeight: () => 0,
      isClear: () => true,
    } as unknown as CityCollision;
    const blocked = createPedestrianSim(collision, streetSurface(), () => false);
    blocked.update(0.016, 50, 0, 0);
    expect(blocked.count()).toBe(0);
    blocked.force(30);
    blocked.update(0.016, 50, 0, 0);
    expect(blocked.count()).toBe(0);
    blocked.dispose();
  });

  test('force(30) places thirty pedestrians across the forward view', () => {
    const collision = {
      walkHeight: () => 0,
      isClear: () => true,
    } as unknown as CityCollision;
    const sim = createPedestrianSim(collision, streetSurface());
    sim.force(30);
    sim.update(0.016, 50, 0, 0);
    expect(sim.count()).toBe(30);
    expect(sim.info().forced).toBe(30);
    const peds = [...sim.values()];
    expect(new Set(peds.map(p => `${p.variantId}:${p.look}`)).size).toBe(30);
    for (const ped of peds) {
      expect(ped.z).toBeLessThan(0); // yaw 0 faces -Z
      expect(Math.hypot(ped.x - 50, ped.z)).toBeLessThan(80);
    }
    sim.force(null);
    sim.update(0.016, 50, 0, 0);
    expect(sim.info().forced).toBeNull();
    disposeAll(sim);
  });
});

function disposeAll(sim: ReturnType<typeof createPedestrianSim>): void {
  sim.dispose();
}

describe('player and NPC looks', () => {
  test('player body variant is stable, in the teenager pool and varies by id', () => {
    const ids = ['a', 'b', 'alice', 'bob', 'Олена', 'solo'];
    const picked = ids.map(playerBodyVariant);
    expect(playerBodyVariant('alice')).toBe(playerBodyVariant('alice'));
    expect(new Set(picked).size).toBeGreaterThan(1);
    for (const id of picked) {
      const variant = PEOPLE_VARIANTS[id]!;
      expect(['teenGirl', 'teenBoy']).toContain(variant.category);
    }
    expect(hashBodyId('x')).toBe(hashBodyId('x'));
    expect(hashBodyId('x')).not.toBe(hashBodyId('y'));
  });

  test('NPC looks keep palette indices and hair colour per look', () => {
    const variant = PEOPLE_VARIANTS[0]!;
    const a = npcAppearanceFor(variant, 'a');
    const b = npcAppearanceFor(variant, 'b');
    for (const look of [a, b]) expect(look.skin).toBeDefined();
    expect(b.pants.equals(a.pants)).toBe(false);
  });
});
