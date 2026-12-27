// The scripted patrol has a road path but no ambient traffic ribbon. Read
// the same stop lines, pedestrian crossings and gates as the town's drivers.
import { ZEBRA_HALF_M } from '../drive/speed-bumps';
import { local, type Heading, type Place } from '../inspection/roadside';
import type { Gate, RoadRules } from '../traffic/road-rules';
import { createArmScanner, type TrafficObstacles } from '../traffic/traffic-arms';

const SCAN_M = 32;
const SLOW_MPS = 7;
const BRAKE_MPS2 = 3;
const ALIGNED = 0.78;
type Rules = Pick<RoadRules, 'forNear' | 'color'>;
type Vehicle = { length: number; width: number };

function gap(p: Heading, gate: Gate) {
  const forward = -Math.sin(p.yaw) * gate.hx - Math.cos(p.yaw) * gate.hz;
  if ((gate.kind === 'stop' ? forward : Math.abs(forward)) < ALIGNED) return null;
  const x = gate.x - p.x,
    z = gate.z - p.z;
  const distance = (x * gate.hx + z * gate.hz) / forward;
  const lateral = Math.abs(x * gate.hz - z * gate.hx);
  return lateral <= gate.half + 1 ? distance : null;
}

export function kerbClear(rules: Rules | null, p: Heading, length: number) {
  let clear = true;
  rules?.forNear(p.x, p.z, 13, g => {
    const d = gap(p, g);
    if (d !== null && Math.abs(d) < length / 2 + ZEBRA_HALF_M + 1) clear = false;
  });
  return clear;
}

export function rideTraffic(size: Vehicle, rules: Rules | null) {
  const scanner = createArmScanner();
  const front = size.length / 2;
  // Keep the distance to the blocker as well as a comfortable braking speed.
  // A pedestrian or light can change a decision in the middle of a frame.
  return (
    pose: Place,
    speed: number,
    people: (() => Iterable<Pick<Place, 'x' | 'y' | 'z'>>) | null,
    arms: TrafficObstacles | null,
  ) => {
    let room = Infinity,
      limit = Infinity;
    if (arms)
      room =
        scanner.scan(arms, pose.x, pose.z, -Math.sin(pose.yaw), -Math.cos(pose.yaw)) - front - 1;
    rules?.forNear(pose.x, pose.z, SCAN_M, g => {
      const distance = gap(pose, g);
      if (distance === null) return;
      const nose = distance - front;
      if (nose < -0.5) return;
      if (g.kind === 'stop' && g.signal) {
        const color = rules.color(g.signal);
        if (color === 'red' || (color === 'amber' && (speed < 1 || nose >= (speed * speed) / 5)))
          room = Math.min(room, nose - 0.25);
      } else if (g.kind === 'zebra') {
        const stop = nose - ZEBRA_HALF_M - 0.8;
        if (!g.signal) limit = Math.min(limit, Math.sqrt(SLOW_MPS ** 2 + 4 * Math.max(0, stop)));
        if (people && stop >= -0.8)
          for (const p of people()) {
            const x = p.x - g.x,
              z = p.z - g.z;
            if (
              Math.abs(p.y - pose.y) < 2 &&
              Math.abs(x * g.hx + z * g.hz) <= ZEBRA_HALF_M + 0.3 &&
              Math.abs(x * g.hz - z * g.hx) < g.half + 0.75
            ) {
              room = Math.min(room, stop);
              break;
            }
          }
      }
    });
    if (people)
      for (const p of people()) {
        if (
          Math.abs(p.y - pose.y) > 1.85 ||
          Math.abs(p.x - pose.x) > SCAN_M ||
          Math.abs(p.z - pose.z) > SCAN_M
        )
          continue;
        const { ahead, side } = local(pose, p);
        if (ahead > 0 && Math.abs(side) < size.width / 2 + 0.57)
          room = Math.min(room, ahead - front - 1);
      }
    room = Math.max(0, room);
    return { room, limit: Math.min(limit, Math.sqrt(2 * BRAKE_MPS2 * room)) };
  };
}
