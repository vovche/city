import { afterEach, describe, expect, test } from 'bun:test';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Session } from '../../src/app/session';
import { createStation } from '../../src/app/station';
import { TRAIN_LENGTH, type StandingTrain } from '../../src/drive/crossing-dynamics';
import { routeFromPoints } from '../../src/drive/rail-routes';
import { letsPeopleOut, stationStop, STOP_S } from '../../src/drive/station-stop';
import { disposeScenes, routeOn, TRACKS, trainsOn } from './station-rig';

afterEach(disposeScenes);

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
