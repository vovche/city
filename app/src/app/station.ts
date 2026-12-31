// The railway station: a standing train is solid, people get out of it and walk into the town, and
// those who wait on the platform get in. Everybody appears inside a carriage or out of sight.
import { boxFromPose } from '../drive/city-collision';
import type { StandingTrain } from '../drive/crossing-dynamics';
import {
  CLEAR_M,
  OFF_M,
  spreadWay,
  waitingSpots,
  wayToTown,
  type Spot,
} from '../drive/station-walk';
import type { StationSide } from '../drive/station-stop';
import type { PeopleCategory } from '../render/avatars/people-variants';
import { riderId, type Guest } from '../render/pedestrian-guests';
import { mayLeaveUnseen } from '../render/pedestrian-hours';
import { personRoll } from '../render/pedestrian-traits';
import type { Session } from './session';

/** The middle of the station; people are there while the viewer is this near, m. */
const STATION: Spot = { x: 2101, z: -655 };
const NEAR_M = 130;
/** Solids of the standing trains: ten numbers for a train, one for each of its cars. */
export const STATION_SOLIDS = { from: 900_200, count: 100 } as const;
/** The side of a standing train keeps people clear of the sweep it makes when it starts, m. */
const TRAIN_WIDTH_M = 3.8;
const LEAST_OUT = 3;
const MOST_OUT = 6;
/** Between two people out of one door, s. */
const APART_S = 1.6;
/** Those outside wait until the others are out: this long after the doors have opened, s. */
const LET_OUT_S = 4;
/** Farther in one frame is a jump over the map: what is there has not been seen yet, m. */
const JUMP_M = 40;
/** Nobody gets out later than this before the doors shut, s. */
const LAST_OUT_S = 6;
/** Newcomers walk up to the platform this long after somebody has got in, s. */
const REFILL_S = 15;
/** People who have left the station and still walk about in sight. */
const MOST_AWAY = 12;
const INSIDE_M = 1;
const REACH_M = 0.15;
const TURN_PER_S = 6;
/** The walk clip goes this far in a second, m. */
const CLIP_MPS = 1.2;
const WALK_MPS = [1.2, 1.5] as const;
const CATEGORIES: readonly PeopleCategory[] = [
  'woman',
  'man',
  'oldWoman',
  'man',
  'woman',
  'oldMan',
];
/** Those who wait look at the track. */
const WAITING_YAW: Readonly<Record<StationSide, number>> = { platform: -0.26, lane: 2.85 };
const SIDES: readonly StationSide[] = ['platform', 'lane'];

interface Person extends Spot {
  body: Guest;
  yaw: number;
  speed: number;
  clipS: number;
  way: Spot[];
  /** Seconds before they start. */
  waitS: number;
  /** The end of the way: into the town, to the waiting place, or into the carriage. */
  goal: 'town' | 'spot' | 'train';
  /** The doorway they pass, for the height of the feet. */
  door: StandingTrain['doors'][number] | null;
  side: StationSide;
  spot: number;
}

export function createStation(s: Session): (dt: number) => void {
  const people: Person[] = [];
  /** Those who walk on by themselves. */
  const away: Guest[] = [];
  const solid = new Map<number, { cars: number; collision: NonNullable<Session['collision']> }>();
  /** The last visit whose passengers have got out, by train. */
  const emptied = new Map<number, number>();
  const refill: Record<StationSide, number> = { platform: 0, lane: 0 };
  let pedestrians = s.pedestrians;
  let from: Spot | null = null;
  let serial = 0;

  const ground = (x: number, z: number): number =>
    s.surfaceIndex.heightAt(x, z) ?? s.collision!.walkHeight(x, z);

  const add = (
    at: Spot,
    yaw: number,
    seed: number,
    rest: Pick<Person, 'way' | 'goal' | 'side'>,
  ) => {
    const roll = personRoll(seed, 1);
    const look = riderId(CATEGORIES[seed % CATEGORIES.length]!, Math.floor(roll * 97));
    const body = s.pedestrians?.addDriver(look, at.x, at.z);
    if (!body) return null;
    const speed = WALK_MPS[0] + (WALK_MPS[1] - WALK_MPS[0]) * roll;
    const person: Person = {
      body, x: at.x, z: at.z, yaw, speed, clipS: roll * 5, waitS: 0, door: null, spot: -1, ...rest,
    }; // prettier-ignore
    people.push(person);
    show(person, false);
    return person;
  };

  function show(person: Person, walking: boolean): void {
    const { x, z, yaw, door, clipS } = person;
    let y = ground(x, z);
    if (door) {
      const out = (x - door.x) * door.outX + (z - door.z) * door.outZ;
      y += (door.y - y) * Math.max(0, Math.min(1, 1 - out / CLEAR_M));
    }
    person.body.hold({ x, y, z, yaw }, walking ? 'walk' : 'idle', clipS);
  }

  /** True at the end of the way. */
  const walk = (person: Person, dt: number): boolean => {
    person.waitS -= dt;
    const to = person.way[0];
    const walking = person.waitS <= 0 && !!to;
    person.clipS += walking ? (dt * person.speed) / CLIP_MPS : dt;
    if (walking) {
      const dx = to.x - person.x;
      const dz = to.z - person.z;
      const far = Math.hypot(dx, dz);
      const step = Math.min(far, person.speed * dt);
      if (far > 0) {
        person.x += (dx / far) * step;
        person.z += (dz / far) * step;
        const by = Math.atan2(-dx, -dz) - person.yaw;
        person.yaw += Math.atan2(Math.sin(by), Math.cos(by)) * Math.min(1, dt * TURN_PER_S);
      }
      if (far - step < REACH_M) person.way.shift();
    }
    show(person, walking);
    return person.waitS <= 0 && person.way.length === 0;
  };

  const doorStep = ({ x, z, outX, outZ }: StandingTrain['doors'][number], out: number): Spot => ({
    x: x + outX * out,
    z: z + outZ * out,
  });

  const letOut = (train: StandingTrain): void => {
    const { call, side, doors } = train;
    const first = train.train * 1000 + call * 10;
    const count = LEAST_OUT + Math.floor(personRoll(first, 2) * (MOST_OUT - LEAST_OUT + 1));
    for (let i = 0; i < count; i++) {
      const door = doors[i % doors.length]!;
      const out = doorStep(door, CLEAR_M);
      // Side by side, not in one another.
      const way = spreadWay(side, out, (personRoll(first + i, 3) - 0.5) * 2 * OFF_M);
      const yaw = Math.atan2(-door.outX, -door.outZ);
      const person = add(doorStep(door, -INSIDE_M), yaw, first + i, {
        way: [out, ...way],
        goal: 'town',
        side,
      });
      if (!person) return;
      person.door = door;
      person.waitS = Math.floor(i / doors.length) * APART_S + personRoll(first + i, 4) * 0.7;
    }
  };

  const nearestDoor = ({ doors }: StandingTrain, { x, z }: Spot) =>
    doors.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b));

  const getIn = (train: StandingTrain): void => {
    let turn = 0;
    for (const person of people) {
      if (person.goal !== 'spot' || person.side !== train.side || person.way.length > 0) continue;
      const door = nearestDoor(train, person);
      person.goal = 'train';
      person.door = door;
      person.way = [doorStep(door, CLEAR_M), doorStep(door, -INSIDE_M)];
      person.waitS = LET_OUT_S + turn++ * 0.8;
      refill[person.side] = REFILL_S;
    }
  };

  /** The doors have shut before somebody was in: back to the waiting place. */
  const stayBehind = (person: Person): void => {
    person.goal = 'spot';
    person.way = [waitingSpots(person.side)[person.spot]!];
    person.waitS = 0;
  };

  const bringWaiting = (side: StationSide, eye: Spot, yaw: number, arrived: boolean): void => {
    const unseen = ({ x, z }: Spot): boolean =>
      arrived ? Math.hypot(x - eye.x, z - eye.z) > 2 : mayLeaveUnseen(x - eye.x, z - eye.z, yaw);
    waitingSpots(side).forEach((spot, i) => {
      if (people.some(p => p.goal !== 'town' && p.side === side && p.spot === i)) return;
      const way = wayToTown(side, spot);
      const start = [spot, way.at(-1)!].find(unseen);
      if (!start) return;
      const person = add(start, WAITING_YAW[side], 500_000 + serial++, {
        way: start === spot ? [] : [...way.toReversed().slice(1), spot],
        goal: 'spot',
        side,
      });
      if (!person) return;
      person.spot = i;
      person.waitS = start === spot ? 0 : i * 3;
    });
  };

  const setSolid = (trains: readonly StandingTrain[]): void => {
    for (const [train, { cars, collision }] of solid) {
      if (trains.some(t => t.train === train) && collision === s.collision) continue;
      for (let i = 0; i < cars; i++) collision.removeSolid(STATION_SOLIDS.from + train * 10 + i);
      solid.delete(train);
    }
    for (const { train, cars } of trains) {
      if (solid.has(train) || !s.collision) continue;
      cars.forEach(({ x, z, yaw, length }, i) =>
        s.collision!.setSolid(
          STATION_SOLIDS.from + train * 10 + i,
          boxFromPose(x, z, yaw, length / 2, TRAIN_WIDTH_M / 2),
        ),
      );
      solid.set(train, { cars: cars.length, collision: s.collision });
    }
  };

  const clear = (): void => {
    for (const { body } of people) body.remove?.();
    for (const body of away) body.remove?.();
    people.length = away.length = 0;
  };

  return dt => {
    const trains: StandingTrain[] = [];
    s.crossings?.forEachStandingTrain(train => trains.push({ ...train }));
    setSolid(trains);
    if (pedestrians !== s.pedestrians) {
      // The city has been replaced, and its people with it.
      pedestrians = s.pedestrians;
      people.length = away.length = 0;
      from = null;
    }
    const camera = s.scene.activeCamera;
    if (dt <= 0 || !pedestrians || !s.collision || !camera) return;
    const { x, z } = camera.globalPosition;
    const eye = { x, z };
    const arrived = !from || Math.hypot(x - from.x, z - from.z) > JUMP_M;
    from = eye;
    if (s.editor || Math.hypot(x - STATION.x, z - STATION.z) > NEAR_M) return clear();
    const ahead = camera.getForwardRay(1).direction;
    const yaw = Math.atan2(-ahead.x, -ahead.z);

    for (const side of SIDES) {
      refill[side] = Math.max(0, refill[side] - dt);
      const busy = trains.some(train => train.side === side);
      if (!busy && (refill[side] === 0 || arrived)) bringWaiting(side, eye, yaw, arrived);
    }
    for (const train of trains) {
      if (train.open < 1 || emptied.get(train.train) === train.call) continue;
      emptied.set(train.train, train.call);
      if (train.shutsInS > LAST_OUT_S) letOut(train);
      getIn(train);
    }
    for (const person of [...people]) {
      if (!pedestrians.personAt(person.body.id)) {
        // The crowd takes away whoever is far behind the player.
        people.splice(people.indexOf(person), 1);
        continue;
      }
      const { goal, side, body } = person;
      if (goal === 'train' && !trains.some(t => t.side === side && t.open === 1)) {
        const { door } = person;
        const out = (person.x - door!.x) * door!.outX + (person.z - door!.z) * door!.outZ;
        if (out > 0) stayBehind(person);
      }
      if (!walk(person, dt) || person.goal === 'spot') continue;
      people.splice(people.indexOf(person), 1);
      if (goal === 'train') body.remove?.();
      else {
        body.leave?.();
        away.push(body);
      }
    }
    if (away.length <= MOST_AWAY) return;
    const gone = away.findIndex(body => {
      const at = pedestrians!.personAt(body.id);
      return !at || mayLeaveUnseen(at.x - x, at.z - z, yaw);
    });
    if (gone >= 0) away.splice(gone, 1)[0]!.remove?.();
  };
}
