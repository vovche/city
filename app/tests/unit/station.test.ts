import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import type { Session } from '../../src/app/session';
import { createStation } from '../../src/app/station';
import {
  createCrossingDynamics,
  parseCrossingManifest,
  TRAIN_LENGTH,
  type StandingTrain,
} from '../../src/drive/crossing-dynamics';
import { routeFromPoints, type RailPoint } from '../../src/drive/rail-routes';
import { letsPeopleOut, stationStop, STOP_S } from '../../src/drive/station-stop';

const scenes: Scene[] = [];
const engines: NullEngine[] = [];
afterEach(() => {
  for (const scene of scenes.splice(0)) scene.dispose();
  for (const engine of engines.splice(0)) engine.dispose();
});
function sceneFor(): Scene {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  engines.push(engine);
  scenes.push(scene);
  return scene;
}

/** The tracks of the station from north-west to south-east, as in crossings.json. */
const TRACKS: Record<string, readonly [number, number][]> = {
  platform: [[1945.3, -690.1], [2002.8, -674.4], [2101.6, -647.2], [2203.3, -619.2], [2246.8, -606.4]],
  second: [[1946.6, -697.2], [2103.8, -655.3], [2208.7, -626.6], [2247.3, -615.8]],
  third: [[1948.5, -704.4], [2106.7, -661.2], [2205.7, -634.5], [2246, -623.7]],
  fourth: [[1946.5, -709.9], [2104, -667.5], [2204.4, -640.2], [2246.8, -628.4]],
  fifth: [[1948, -715.1], [2109.8, -671], [2205.5, -644.8], [2249.6, -632.6]],
  lane: [[1947.9, -728.4], [1973.6, -725], [2090.7, -693.1], [2114.5, -686], [2152.6, -674.6], [2200.3, -655.5], [2253.3, -633.6]],
}; // prettier-ignore

/** One of them, with a kilometre of straight track added at both ends. */
function routeOn(name: string) {
  const points = TRACKS[name]!;
  const beyond = (a: readonly number[], b: readonly number[]): RailPoint => {
    const l = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!);
    return [b[0]! + ((b[0]! - a[0]!) / l) * 1000, 33, b[1]! + ((b[1]! - a[1]!) / l) * 1000];
  };
  return routeFromPoints([
    beyond(points[1]!, points[0]!),
    ...points.map(([x, z]): RailPoint => [x, 33, z]),
    beyond(points.at(-2)!, points.at(-1)!),
  ]);
}
const manifest = parseCrossingManifest({
  format: 'bell-okhtyrka-crossings',
  version: 1,
  crossings: [],
  rails: [{ id: 'any', points: [[0, 0, 0], [1, 0, 0]] }],
})!; // prettier-ignore
const trainsOn = (tracks: string[], elapsed?: () => number) =>
  createCrossingDynamics(sceneFor(), manifest, tracks.map(routeOn), elapsed);

describe('the stop', () => {
  test('only the two outer tracks have a way out', () => {
    expect(stationStop(routeOn('platform'))?.side).toBe('platform');
    expect(stationStop(routeOn('lane'))?.side).toBe('lane');
    for (const name of ['second', 'third', 'fourth', 'fifth']) {
      expect(stationStop(routeOn(name))).toBeNull();
      expect(letsPeopleOut(routeOn(name))).toBeFalse();
    }
    expect(letsPeopleOut(routeFromPoints([[0, 0, 0], [900, 0, 0]]))).toBeTrue(); // prettier-ignore
  });

  for (const name of ['platform', 'lane'])
    for (const direction of [1, -1] as const)
      for (const hz of [10, 60, 144])
        test(`${name}, direction ${direction}, ${hz} frames per second: smooth and exact`, () => {
          const trains = trainsOn([name]);
          const { arc } = stationStop(routeOn(name))!;
          const target = arc + (direction * TRAIN_LENGTH) / 2;
          trains.debug.setTrainArc(target - direction * 400, direction);
          let last = target - direction * 400;
          let speed = 14;
          let stood = 0;
          for (let i = 0; i < 100 * hz; i++) {
            trains.update(1 / hz);
            const at = trains.debug.state().train.arc;
            const now = Math.abs(at - last) * hz;
            // 0.6 m/s² and never a jerk.
            expect(Math.abs(now - speed)).toBeLessThan(0.6 / hz + 0.05);
            if (at === last) {
              stood++;
              expect(at).toBeCloseTo(target, 6);
              expect(trains.heardTrains()[0]!.speed).toBeLessThan(0.05);
            } else expect((at - last) * direction).toBeGreaterThan(0);
            last = at;
            speed = now;
          }
          expect(Math.abs(stood / hz - STOP_S)).toBeLessThan(0.25);
          expect(speed).toBeCloseTo(14, 3);
        });

  test('a room has every train at one place, also for those who join during the stop', () => {
    let now = 0;
    const [a, b] = [trainsOn(['platform', 'lane'], () => now), trainsOn(['platform', 'lane'], () => now)]; // prettier-ignore
    let stops = 0;
    for (let i = 1; i <= 400 * 60; i++) {
      now = i / 60;
      a.update(1 / 60);
      if (i % 4 === 0) b.update(1 / 15);
      if (i % 60) continue;
      expect(b.debug.state().trains).toEqual(a.debug.state().trains);
      const calls: number[] = [];
      a.forEachStandingTrain(train => calls.push(train.train, train.call));
      if (!calls.length || stops++ % 20) continue;
      const late = trainsOn(['platform', 'lane'], () => now);
      // A long way back is caught up with in several frames.
      for (let k = 0; k < 4; k++) late.update(1 / 60);
      const theirs: number[] = [];
      late.forEachStandingTrain(train => theirs.push(train.train, train.call));
      expect(theirs).toEqual(calls);
      expect(late.debug.state().trains).toEqual(a.debug.state().trains);
    }
    expect(stops).toBeGreaterThan(40);
  });
});

interface Body {
  id: number;
  x: number;
  y: number;
  z: number;
  clip: string;
  gone: 'removed' | 'left' | null;
}

/** The station with one train and a viewer; the people are only written down. */
function station(track: string, eye: { x: number; z: number; yaw: number }) {
  const trains = trainsOn([track]);
  const bodies: Body[] = [];
  const solids = new Map<number, unknown>();
  const camera = {
    get globalPosition() {
      return { x: eye.x, y: 35, z: eye.z };
    },
    getForwardRay: () => ({ direction: new Vector3(-Math.sin(eye.yaw), 0, -Math.cos(eye.yaw)) }),
  };
  const s = {
    crossings: trains,
    scene: { activeCamera: camera },
    surfaceIndex: { heightAt: () => 33 },
    collision: {
      setSolid: (id: number, box: unknown) => solids.set(id, box),
      removeSolid: (id: number) => solids.delete(id),
    },
    pedestrians: {
      personAt: (id: number) => (bodies[id]!.gone === 'removed' ? null : bodies[id]!),
      addDriver(_seed: number, x: number, z: number) {
        const body: Body = { id: bodies.length, x, y: 33, z, clip: '', gone: null };
        bodies.push(body);
        return {
          id: body.id,
          hold: (at: object, clip: string) => Object.assign(body, at, { clip }),
          remove: () => (body.gone = 'removed'),
          leave: () => (body.gone = 'left'),
        };
      },
    },
  } as unknown as Session;
  const step = createStation(s);
  const run = (seconds: number, each?: (standing: StandingTrain | null) => void) => {
    for (let i = 0; i < seconds * 20; i++) {
      trains.update(0.05);
      step(0.05);
      let standing: StandingTrain | null = null;
      trains.forEachStandingTrain(train => (standing = { ...train }));
      each?.(standing);
    }
  };
  const { arc } = stationStop(routeOn(track))!;
  const send = () => trains.debug.setTrainArc(arc + TRAIN_LENGTH / 2 - 250, 1);
  return { bodies, solids, run, send, eye };
}

/** Whether the step from a to b goes over the middle of a track. */
function crossesTrack(a: Body, b: Body): boolean {
  const side = (ax: number, az: number, bx: number, bz: number, x: number, z: number) =>
    Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax));
  return Object.values(TRACKS).some(points =>
    points.slice(1).some(([cx, cz], i) => {
      const [ax, az] = points[i]!;
      return (
        side(ax, az, cx, cz, a.x, a.z) !== side(ax, az, cx, cz, b.x, b.z) &&
        side(a.x, a.z, b.x, b.z, ax, az) !== side(a.x, a.z, b.x, b.z, cx, cz)
      );
    }),
  );
}

/** Metres outside the nearest wall of the train; negative inside a car. */
function outside({ cars }: StandingTrain, { x, z }: Body): number {
  return Math.min(
    ...cars.map(car => {
      const dx = x - car.x;
      const dz = z - car.z;
      const along = Math.abs(dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw)) - car.length / 2;
      const across = Math.abs(dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw)) - 1.58;
      return Math.max(along, across);
    }),
  );
}

describe('the people', () => {
  // On the platform with the back to the building; at the lane with the back to the houses.
  const views = {
    platform: { x: 2093.5, z: -640.5, yaw: 0 },
    lane: { x: 2100, z: -700, yaw: Math.PI },
  };
  for (const track of ['platform', 'lane'] as const)
    test(`${track}: they get out of the doors, walk into the town and nobody pops up`, () => {
      const { bodies, solids, run, send, eye } = station(track, { ...views[track] });
      send();
      let before: Body[] = [];
      let out = 0;
      let through = 0;
      run(130, train => {
        for (const body of bodies) {
          const old = before[body.id];
          if (!old) {
            const inside = train && outside(train, body) < 0;
            // The first ones, on both sides, were there when the viewer came.
            const unseen = body.id < 6 || Math.cos(eye.yaw) * (body.z - eye.z) > 0;
            expect(inside || unseen).toBeTruthy();
            if (inside) out++;
            continue;
          }
          if (old.gone) continue;
          expect(Math.hypot(body.x - old.x, body.z - old.z)).toBeLessThan(0.1);
          expect(Math.abs(body.y - old.y)).toBeLessThan(0.08);
          expect(crossesTrack(old, body) && !(train && outside(train, body) < 0)).toBeFalse();
          if (body.gone === 'removed') expect(outside(train!, body)).toBeLessThan(0);
          // Through the side of a carriage only at an open door.
          if (train && outside(train, old) < 0 !== outside(train, body) < 0) {
            through++;
            expect(train.open).toBeGreaterThan(0.5);
            const far = train.doors.map(door => Math.hypot(door.x - body.x, door.z - body.z));
            expect(Math.min(...far)).toBeLessThan(0.4);
          }
        }
        expect(solids.size).toBe(train ? 4 : 0);
        before = bodies.map(body => ({ ...body }));
      });
      expect(out).toBeGreaterThanOrEqual(3);
      expect(out).toBeLessThanOrEqual(6);
      expect(bodies.filter(body => body.gone === 'left')).toHaveLength(out);
      expect(bodies.filter(body => body.gone === 'removed')).toHaveLength(3);
      expect(through).toBe(out + 3);
      // The next ones have come up from the town.
      expect(bodies.filter(body => !body.gone && body.clip === 'idle')).toHaveLength(6);
    });

  test('a viewer who goes away takes the people along, and nobody is there from afar', () => {
    const { bodies, run, eye } = station('platform', { ...views.platform });
    run(1);
    expect(bodies.length).toBeGreaterThan(0);
    eye.x += 400;
    run(1);
    expect(bodies.every(body => body.gone === 'removed')).toBeTrue();
  });
});
