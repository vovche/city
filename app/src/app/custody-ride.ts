import { rectangleGap, type MovingBody } from '../drive/impact-geometry';
import { local, offset, type Heading, type Place, type Point } from '../inspection/roadside';
import { pickupPosition, stationApproach } from '../police/escort';
import { createPoliceCar, PATROL_MODELS } from '../police/police-car-mesh';
import {
  lanePose,
  lengthOf,
  lineOf,
  routeBetween,
  shownStretches,
  type RoadRow,
} from '../police/route';
import { kerbClear, rideTraffic } from '../police/ride-traffic';
import { roadRules } from './road-rules';
import { cornerSpeed } from '../police/smooth-way';
import { rearSeat } from './custody-seat';
import type { Session } from './session';
import { wetAt } from './wet';

const SPEED_MPS = 13;
const ACCEL_MPS2 = 4;
const BRAKE_MPS2 = 5;
const FORWARD_M = 23;
const YIELD_M = 2.2;
const WAIT_S = 3.5;
const SHOWN_END_M = 22;

export function custodyRide(s: Session, from: Heading, door: Heading, cut: () => void) {
  const wet = wetAt(s);
  const way = routeBetween((s.surface?.roads ?? []) as unknown as RoadRow[], from, door) ?? [
    from,
    door,
  ];
  const yardM = stationApproach(way);
  const total = lengthOf(way);
  const stretches = shownStretches(total);
  const model = PATROL_MODELS[Math.abs(Math.round(from.x + from.z)) % PATROL_MODELS.length];
  const car =
    s.fleet && createPoliceCar(s.scene, s.fleet, s.carLibrary?.specs ?? [], 'police', model);
  const size = car?.spec ?? { length: 4.34, width: 1.81 };
  const rules = s.surface ? roadRules(s) : null;
  const traffic = rideTraffic(size, rules);
  const seat = car && rearSeat(s, car);
  const landing = (pose: Heading) => seat?.landing(pose) ?? offset(pose, 1.64, -1.23);
  const free = ({ x, z }: Point, radius = 0.32) =>
    !wet(x, z) && !!s.collision?.isClear(x, z, radius) && !s.collision.fenced(x, z, radius);
  const at = (m: number) => lanePose(way, m);
  const height = ({ x, z }: Point) => s.surfaceIndex.heightAt(x, z) ?? s.walker!.groundAt(x, z);
  const nearby = (pose: Point, reach: number, visit: (b: MovingBody) => void) => {
    s.traffic?.forEachNearbyCar(pose.x, pose.z, reach, visit);
    s.buses?.forEachNearbyBus(pose.x, pose.z, reach, visit);
  };
  function clear(pose: Heading) {
    if (!kerbClear(rules, pose, size.length)) return false;
    const half = size.width / 2;
    const axle = (size.length - size.width) / 2;
    for (const f of [-axle, 0, axle]) if (!free(offset(pose, 0, f), half + 0.06)) return false;
    let blocked = false;
    const y = height(pose);
    nearby(pose, 13, b => {
      if (Math.abs(b.to.y - y) > 1.65) return;
      if (rectangleGap(pose.x - b.to.x, pose.z - b.to.z, b.to.yaw, b, pose.yaw, size) < 0.96)
        blocked = true;
    });
    return !blocked;
  }
  const picked = pickupPosition(from, at, total, clear, landing, free, size);
  const first = picked?.m ?? 0;
  let metre = first;
  let stretch = 0,
    speed = 0,
    stopped = 0,
    reported = -1;
  let pose: Place = { ...at(metre), y: height(at(metre)) };
  let skip = false,
    arrived = false;
  let moved = true;
  const arrive = () => {
    for (let d = 0; d <= SHOWN_END_M; d += 1.2) {
      const m = Math.max(first, total - d);
      const spot = at(m);
      if (clear(spot) && free(landing(spot))) return m;
    }
    return total;
  };
  let destination = total,
    chosen = false;
  function place(dt: number) {
    const p = at(metre);
    pose = { ...p, y: height(p) };
    if (car && s.fleet) {
      const { x, y, z, yaw } = pose;
      const front = height(offset(p, 0, 1.32)),
        rear = height(offset(p, 0, -1.32));
      const left = height(offset(p, -0.77, 0)),
        right = height(offset(p, 0.77, 0));
      s.fleet.setPose(car.mesh, x, y, z, yaw, undefined, dt);
      car.mesh.rotation.x = Math.atan((front - rear) / 2.64);
      car.mesh.rotation.z = Math.atan((right - left) / 1.54);
      s.custodyArea = {
        ...p,
        width: size.width,
        length: size.length,
        vx: -Math.sin(yaw) * speed,
        vz: -Math.cos(yaw) * speed,
        model: car.spec.id,
      };
      if ((metre === first || metre === destination) && reported !== metre) {
        s.friends?.custodyCar(pose);
        reported = metre;
      }
    }
  }
  function trafficRoom() {
    let gap = FORWARD_M;
    nearby(pose, FORWARD_M + 9, b => {
      if (Math.abs(b.to.y - pose.y) > 1.85) return;
      const { ahead, side } = local(pose, b.to);
      const turn = b.to.yaw - pose.yaw;
      const c = Math.abs(Math.cos(turn)),
        t = Math.abs(Math.sin(turn));
      if (ahead < 0 || Math.abs(side) > (size.width + c * b.width + t * b.length) / 2 + 0.13)
        return;
      gap = Math.min(gap, ahead - (size.length + c * b.length + t * b.width) / 2 - YIELD_M);
    });
    return Math.max(0, gap);
  }
  function drive(dt: number) {
    if (arrived) return true;
    if (skip || stopped > WAIT_S) {
      cut();
      metre = destination = arrive();
      moved = arrived = true;
      speed = 0;
      place(dt);
      return true;
    }
    const last = stretch === stretches.length - 1;
    if (last && total - metre < SHOWN_END_M + 9 && !chosen) {
      destination = arrive();
      chosen = true;
    }
    const end = last ? destination : stretches[stretch]![1];
    const room = Math.max(0, end - metre);
    const top = last ? Math.min(SPEED_MPS, Math.sqrt(2 * ACCEL_MPS2 * room) + 0.24) : SPEED_MPS;
    const yardSpeed =
      yardM > 0
        ? Math.sqrt(4.1 ** 2 + 2 * ACCEL_MPS2 * Math.max(0, total - yardM - metre))
        : SPEED_MPS;
    const ahead = trafficRoom();
    const seen = traffic(pose, speed, s.pedestrians?.people ?? null, s.roadObstacles());
    const target = Math.min(
      cornerSpeed(lineOf(way), metre, top),
      Math.sqrt(2 * BRAKE_MPS2 * ahead),
      yardSpeed,
      seen.limit,
    );
    speed = Math.max(speed - BRAKE_MPS2 * dt, Math.min(target, speed + ACCEL_MPS2 * dt));
    const step = Math.min(room, speed * dt, ahead, seen.room);
    if (dt > 0) speed = Math.min(speed, step / dt);
    metre += step;
    stopped = step < dt * 0.08 ? stopped + dt : 0;
    if (metre >= end) {
      if (last) {
        arrived = true;
        speed = 0;
        place(dt);
        return true;
      }
      metre = stretches[++stretch]![0];
      moved = true;
      cut();
    }
    place(dt);
    return false;
  }
  return {
    available: !!picked && !!car,
    car,
    seat,
    free,
    landing,
    size,
    get pickup() {
      return picked?.way ?? null;
    },
    get pose() {
      return pose;
    },
    cut() {
      const fresh = moved;
      moved = false;
      return fresh;
    },
    drive,
    place,
    skip() {
      skip = true;
    },
    dispose() {
      s.custodyArea = null;
      seat?.finish();
      car?.dispose();
      if (reported !== -1) s.friends?.custodyCar(null);
    },
  };
}
