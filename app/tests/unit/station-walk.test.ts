// The lines people really walk at the station, against what stands there: the things of the streets
// and, where the map is installed, the walls, fences and parked cars of drive.json.
import { afterAll, describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCityCollision, type CollisionSurface } from '../../src/drive/city-collision';
import { TRAIN_LENGTH, type StandingTrain } from '../../src/drive/crossing-dynamics';
import { stationStop, type StationSide } from '../../src/drive/station-stop';
import {
  CLEAR_M,
  OFF_M,
  spreadWay,
  waitingSpots,
  wayToTown,
  type Spot,
} from '../../src/drive/station-walk';
import { EQUIPMENT } from '../../src/render/city/things/equipment';
import type { LibraryJson } from '../../src/render/city/things/library-types';
import { footprintOf, type Footprint } from '../../src/render/city/things/thing-places';
import { disposeScenes, routeOn, trainsOn } from './station-rig';

afterAll(disposeScenes);

/** Half the width of a person, and a little air, m. */
const BODY_M = 0.35;
/** From the middle of a track to the side of a standing train, and air to its edge, m. */
const EDGE_M = 1.6 + 0.4;
const STEP_M = 0.1;
const PUBLIC = join(import.meta.dir, '../../public');
const read = <T>(path: string): T => JSON.parse(readFileSync(join(PUBLIC, path), 'utf8')) as T;

const models: LibraryJson['things'] = {
  ...read<LibraryJson>('assets/things/things.json').things,
  ...EQUIPMENT,
};
const prints: (Footprint & { name: string })[] = Object.entries(
  read<{ things: Record<string, number[][]> }>('assets/things/street.json').things,
).flatMap(([name, rows]) => {
  const { box: all, solid } = models[name]!;
  // What stands on the ground: a roof or an awning beyond the walls is walked under.
  const box = (solid ? [solid[0], 0, solid[1], solid[2], 0, solid[3]] : all.flat()) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  return rows
    .filter(([x, , z]) => Math.hypot(x! - 2100, z! + 660) < 120)
    .map(([x, , z, yaw]) => ({ name, ...footprintOf({ box }, { x: x!, z: z!, yaw: yaw! }) }));
});

/** Metres from a point to the footprint of a thing, 0 inside. */
function gapTo({ x, z, cos, sin, halfX, halfZ }: Footprint, at: Spot): number {
  const dx = at.x - x;
  const dz = at.z - z;
  const across = Math.abs(dx * cos - dz * sin) - halfX;
  const along = Math.abs(dx * sin + dz * cos) - halfZ;
  return Math.hypot(Math.max(across, 0), Math.max(along, 0));
}

/** The doors of a train that stands on this track, having come in this direction. */
function doorsOf(track: string, direction: 1 | -1): StandingTrain['doors'] {
  const trains = trainsOn([track]);
  const { arc } = stationStop(routeOn(track))!;
  trains.debug.setTrainArc(arc + (direction * TRAIN_LENGTH) / 2 - direction * 100, direction);
  let doors: StandingTrain['doors'] = [];
  for (let i = 0; i < 1000 && doors.length === 0; i++) {
    trains.update(0.05);
    trains.forEachStandingTrain(train => (doors = train.doors.map(door => ({ ...door }))));
  }
  return doors;
}

/** Every line somebody walks on this side, whatever the door and the direction of the train. */
function lines(side: StationSide): Spot[][] {
  const doors = [...doorsOf(side, 1), ...doorsOf(side, -1)];
  expect(doors).toHaveLength(6);
  const step = ({ x, z, outX, outZ }: (typeof doors)[number], out: number): Spot => ({
    x: x + outX * out,
    z: z + outZ * out,
  });
  const found: Spot[][] = [];
  for (const door of doors) {
    const out = step(door, CLEAR_M);
    for (const off of [-OFF_M, 0, OFF_M])
      found.push([step(door, 0), out, ...spreadWay(side, out, off)]);
  }
  for (const spot of waitingSpots(side)) {
    // Up from the town.
    found.push([...wayToTown(side, spot).toReversed(), spot]);
    // Into either train, by the nearest door.
    for (const train of [doors.slice(0, 3), doors.slice(3)]) {
      const far = (door: Spot): number => Math.hypot(door.x - spot.x, door.z - spot.z);
      const door = train.reduce((a, b) => (far(a) <= far(b) ? a : b));
      found.push([spot, step(door, CLEAR_M), step(door, 0)]);
    }
  }
  return found;
}

function* along(line: readonly Spot[]): Generator<Spot> {
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / STEP_M) || 1;
    for (let k = 0; k <= steps; k++)
      yield { x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps };
  }
}

/** Metres from a point to the middle of the nearest of the tracks. */
function fromTracks(at: Spot): number {
  return Math.min(
    ...['platform', 'second', 'third', 'fourth', 'fifth', 'lane'].map(name => {
      const { xyz, arc } = routeOn(name);
      let least = Infinity;
      for (let i = 1; i < arc.length; i++) {
        const ax = xyz[i * 3 - 3]!;
        const az = xyz[i * 3 - 1]!;
        const dx = xyz[i * 3]! - ax;
        const dz = xyz[i * 3 + 2]! - az;
        const l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((at.x - ax) * dx + (at.z - az) * dz) / l2));
        least = Math.min(least, Math.hypot(at.x - ax - dx * t, at.z - az - dz * t));
      }
      return least;
    }),
  );
}

for (const side of ['platform', 'lane'] as const)
  describe(`the ${side} side`, () => {
    test('nobody walks or waits in a thing of the streets', () => {
      for (const line of lines(side))
        for (const at of along(line))
          for (const print of prints)
            expect(gapTo(print, at), `${print.name} at ${at.x}, ${at.z}`).toBeGreaterThan(BODY_M);
    });

    test('nobody comes near the edge but to get in or out', () => {
      for (const spot of waitingSpots(side)) expect(fromTracks(spot)).toBeGreaterThan(4);
      for (const line of lines(side))
        for (const at of along(line)) {
          // Between the doorway and the step before it they are at the train.
          const boarding = fromTracks(at) < 1.6 + CLEAR_M;
          expect(fromTracks(at)).toBeGreaterThan(boarding ? 1.5 : EDGE_M);
        }
    });

    test.if(existsSync(join(PUBLIC, 'okhtyrka/drive.json')))(
      'no way goes through a wall, a fence or a parked car',
      () => {
        const collision = createCityCollision(read<CollisionSurface>('okhtyrka/drive.json'));
        for (const line of lines(side))
          for (const at of along(line)) {
            expect(collision.isClear(at.x, at.z, BODY_M), `${at.x}, ${at.z}`).toBeTrue();
            expect(collision.fenced(at.x, at.z, BODY_M), `${at.x}, ${at.z}`).toBeFalse();
          }
      },
    );
  });
