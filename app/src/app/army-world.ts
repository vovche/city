import { LENGTH_M, WIDTH_M, type Heading } from '../army/armour';
import { airSight, type Flight } from '../army/flight';
import { boxFromPose } from '../drive/city-collision';
import { rectangleGap } from '../drive/impact-geometry';
import type { Point } from '../police/route';
import { clearLine } from '../police/sight';
import { GROUND_KIND } from '../render/city/ground-kinds';
import { drivenSize } from './driving';
import type { Session } from './session';
import { wetAt } from './wet';

const TANK_ID = 900_003;
const HULL = { length: LENGTH_M, width: WIDTH_M };
const CLEARANCE_M = 0.45;
const EYE_M = 1.16;
const ARM_M = 4;

export function armyWorld(s: Session, id = TANK_ID, hull = HULL) {
  const { length, width } = hull;
  const end = length / 2 - width / 2 + 0.26;
  const centres = [-end, 0, end];
  const wet = wetAt(s);
  const height = (x: number, z: number) =>
    s.surfaceIndex.heightAt(x, z) ?? s.collision!.walkHeight(x, z);
  const roof = (x: number, z: number) => s.helicopter?.world.roofAt(x, z)?.top ?? null;
  const blocks = (x: number, z: number) => s.collision!.collideCircle(x, z, 0.12, id, true).hit;
  const clear = (a: Point, b: Point) => clearLine(blocks, a.x, a.z, b.x, b.z);
  function open(p: Heading) {
    const map = s.collision!;
    const dx = Math.sin(p.yaw),
      dz = Math.cos(p.yaw);
    for (const step of centres) {
      const x = p.x + dx * step,
        z = p.z + dz * step;
      if (wet(x, z) || map.fenced(x, z, width / 2) || !map.isClear(x, z, width / 2, id))
        return false;
      const kind = s.city?.kindAt(x, z);
      if (
        kind &&
        kind !== GROUND_KIND.asphalt &&
        kind !== GROUND_KIND.track &&
        kind !== GROUND_KIND.paving
      )
        return false;
    }
    const near = (x: number, z: number, extra: number) =>
      Math.abs((x - p.x) * dx + (z - p.z) * dz) < length / 2 + extra &&
      Math.abs((x - p.x) * dz - (z - p.z) * dx) < width / 2 + extra;
    for (const ped of s.pedestrians?.people() ?? []) if (near(ped.x, ped.z, 0.93)) return false;
    const walker = s.walkerOnRoad();
    if (walker && near(walker.x, walker.z, 1.05)) return false;
    const touches = (at: Heading, size: typeof HULL) =>
      rectangleGap(at.x - p.x, at.z - p.z, p.yaw, hull, at.yaw, size) < CLEARANCE_M;
    if (s.driveActive && s.drive && touches(s.drive.pose(), drivenSize(s))) return false;
    for (const { motor, spec } of s.law?.policeCars() ?? [])
      if (touches(motor.pose(), spec)) return false;
    for (const { to, length, width } of s.friends?.roadCars() ?? [])
      if (touches(to, { length, width })) return false;
    let occupied = false;
    s.traffic?.forEachNearbyCar(p.x, p.z, 13, body => {
      if (touches(body.to, body)) occupied = true;
    });
    s.roadObstacles()?.forEachArm(
      p.x - ARM_M,
      p.z - ARM_M,
      p.x + ARM_M,
      p.z + ARM_M,
      (_slot, _id, ax, az, bx, bz, down) => {
        if (!down) return;
        const n = Math.max(1, Math.ceil(Math.hypot(ax - bx, az - bz)));
        for (let i = 0; i <= n; i++)
          if (near(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, CLEARANCE_M))
            occupied = true;
      },
    );
    return !occupied;
  }
  return {
    height,
    roof,
    clear,
    open,
    airClear(f: Flight, at: Point) {
      if (!s.helicopter) return clear(f, at);
      return airSight(f, { x: at.x, z: at.z, y: height(at.x, at.z) + EYE_M }, roof);
    },
    occupy(at: Heading) {
      s.collision!.setSolid(id, boxFromPose(at.x, at.z, at.yaw, length / 2, width / 2));
    },
    release() {
      s.collision?.removeSolid(id);
    },
  };
}
