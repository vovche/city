// One physical pose per nearby scheduled vehicle, shared by riders, the rest of
// the traffic, the collision index and the cameras. A takeover leaves this pool.
import { createDispatch, type BusRoad } from '../bus/dispatch';
import { driveBusRoute } from '../bus/drive-route';
import type { BusObstacle, Coach } from '../bus/driver';
import { busSupport, type BusSupport } from '../bus/ground';
import { busTime, busLines } from '../bus/network';
import { SHAPES } from '../bus/seats';
import type { BusState, Line } from '../bus/timetable';
import type { PostArm } from '../inspection/arm';
import { boxFromPose } from '../drive/city-collision';
import { createDriveMode, type DriveMode, type DriveSurface } from '../drive/drive';
import { frontWheelAngle } from '../drive/hero/hero-car';
import { movesForImpact, type MovingBody } from '../drive/impact-geometry';
import type { TrafficOptions } from '../traffic/traffic';
import type { RoadBody } from '../traffic/traffic-bodies';
import type { RoadHeight } from '../traffic/traffic-height';
import type { Session } from './session';

const RUNTIME_ID = 700_000;
const SOLID_M = 80;

export interface BusAt {
  line: Line;
  bus: number;
}
export interface BusPose extends BusSupport {
  x: number;
  z: number;
  yaw: number;
  state: BusState;
  steer: number;
}

export const keyOf = ({ line, bus }: BusAt): string => `${line.route.id}:${bus}`;
interface Service extends BusAt {
  id: number;
  key: string;
  coach: Coach;
}
interface ActiveBus {
  motor: DriveMode;
  pose: BusPose;
  body: MovingBody;
  moving: boolean;
}

export function createBusTraffic(s: Session, riding: () => BusAt | null) {
  let road: { surface: DriveSurface; height: RoadHeight } | null = null;
  const live = new Map<string, ActiveBus>();
  const solid = new Map<number, MovingBody>();
  const bodies: RoadBody[] = [];
  const others: BusObstacle[] = [];
  const withArmour: RoadBody[] = [];
  const near: Service[] = [];
  const services = new Map<Coach, Service>();
  let passenger: string | undefined;

  const move: BusRoad['move'] = (coach, at, next, dt) => {
    const map = s.collision;
    if (!road || !map) return false;
    const here = services.get(coach)!;
    const shape = SHAPES[coach.plan.route.kind];
    const current = live.get(here.key);
    const motor =
      current?.motor ??
      createDriveMode(s.scene, road.surface, map, undefined, s.surfaceIndex, { hud: false });
    if (dt === null || !current) {
      motor.setLongBody(shape.length, shape.width);
      motor.place(at.x, at.z, at.yaw);
      motor.setActive(true);
    }
    const from = motor.pose();
    motor.setObstacles(s.crossings?.obstacles ?? null);
    const moved = driveBusRoute(motor, coach.plan.path, shape.length, at, next);
    if (!moved && (dt === null || !current)) {
      if (!current) motor.dispose();
      return false;
    }
    const to = motor.pose();
    const moving = dt !== null && movesForImpact(from, to, shape, dt);
    const pose = {
      ...to,
      ...busSupport(to, shape, road.height),
      state: next,
      steer: frontWheelAngle(motor.motion()),
    };
    live.set(here.key, { motor, pose, body: { from, to, ...shape }, moving });
    return moved;
  };
  const dispatch = createDispatch(busLines(), {
    move,
    riding: bus => services.get(bus)!.key === passenger,
  });
  dispatch.fleet.forEach((coach, i) => {
    const line = dispatch.lines.find(l => l.route === coach.plan.route)!;
    const at = { line, bus: coach.bus };
    services.set(coach, { ...at, id: RUNTIME_ID + i, key: keyOf(at), coach });
  });

  function release(here: Service) {
    if (solid.delete(here.id)) s.collision?.removeSolid(here.id);
    live.get(here.key)?.motor.dispose();
    live.delete(here.key);
  }

  function barrier(arm: PostArm | null) {
    if (!arm) return;
    const pass = arm.clearedCoach;
    if (pass === null) others.push(arm.body);
    else others.push({ ...arm.body, cleared: dispatch.fleet[pass]! });
  }

  const transit: NonNullable<TrafficOptions['transit']> = (eye, cars, player, walker, held) => {
    if (!road || !s.collision || s.replays?.playing || s.editor) return;
    const mine = riding();
    passenger = mine ? keyOf(mine) : undefined;
    // The dispatcher handles bus-to-bus clearance. Remove last frame's boxes
    // while moving so the physical sweep cannot hit its own tail.
    for (const id of solid.keys()) s.collision.removeSolid(id);
    solid.clear();
    bodies.length = others.length = near.length = 0;
    const armour = s.law?.armour();
    if (armour) for (const unit of armour) others.push(unit);
    for (const { to, length, width } of s.friends?.roadCars() ?? [])
      others.push({ ...to, length, width });
    for (const { motor, spec } of s.law?.policeCars() ?? [])
      others.push({ ...motor.pose(), length: spec.length, width: spec.width });
    if (s.postArea) others.push(s.postArea);
    if (s.patrolArea) others.push(s.patrolArea);
    if (s.custodyArea) others.push(s.custodyArea);
    barrier(s.postArm);
    barrier(s.returnArm);
    const coaches = dispatch.update(
      busTime(),
      eye,
      cars,
      player,
      mine ? null : walker,
      s.crossings?.isClosed,
      others,
      held,
    );
    for (const here of services.values()) {
      const { coach, id, key } = here;
      const active = live.get(key);
      if (!active) continue;
      if (!coach.active) {
        release(here);
        continue;
      }
      active.pose.state = coach.state;
      near.push(here);
      if (key !== passenger && Math.hypot(coach.x - eye.x, coach.z - eye.z) > SOLID_M) continue;
      bodies.push(coach);
      solid.set(id, active.body);
      s.collision.setSolid(
        id,
        boxFromPose(coach.x, coach.z, coach.yaw, coach.length / 2, coach.width / 2),
      );
    }
    if (!armour?.length) return coaches;
    withArmour.length = 0;
    withArmour.push(...coaches, ...armour);
    return withArmour;
  };

  const forEachNearbyBus = (
    x: number,
    z: number,
    radius: number,
    visit: (bus: MovingBody, index: number) => void,
  ) => {
    for (const [id, bus] of solid)
      if (Math.abs(bus.to.x - x) <= radius && Math.abs(bus.to.z - z) <= radius)
        visit(bus, id - RUNTIME_ID);
  };

  return {
    transit,
    forEachNearbyBus,
    near,
    lines: dispatch.lines,
    setup(surface: DriveSurface, height: RoadHeight) {
      road = { surface, height };
    },
    pose: (at: BusAt) => live.get(keyOf(at))?.pose ?? null,
    visible: (key: string) => live.has(key),
    roadBodies: () => bodies,
    forEachMovingCar(visit: (body: MovingBody) => void) {
      for (const bus of live.values()) if (bus.moving) visit(bus.body);
    },
    take(key: string) {
      for (const here of services.values()) {
        if (here.key !== key) continue;
        dispatch.take(here.coach);
        release(here);
        const i = near.indexOf(here),
          j = bodies.indexOf(here.coach);
        if (i >= 0) near.splice(i, 1);
        if (j >= 0) bodies.splice(j, 1);
        return here;
      }
      return null;
    },
    dispose() {
      for (const here of services.values()) release(here);
      near.length = bodies.length = 0;
    },
  };
}
