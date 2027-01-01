// The vehicles of the rental stands: where each one is now, drawn when the camera is near, and back
// at its stand a while after somebody left it elsewhere.
import rows from '../drive/ride-stands.json';
import { RIDE_KINDS, STAND_ROW, standPlace, type RideKind, type Stand } from '../drive/ride-spots';
import { createParkedRides, loadRideShape, type RideShape } from '../render/ride-mesh';
import type { Session } from './session';
import { homeOnly } from './town';

export const STANDS: readonly Stand[] = homeOnly(rows);
const DRAW_M = 150;
/** A vehicle left elsewhere goes home after this long, once nobody is near, s and m. */
const HOME_AFTER_S = 180;
const HOME_UNSEEN_M = 60;
const REDRAW_S = 0.5;
/** How far a place taken by something is moved back from the road, m. */
const SHIFTS_M = [0, 0.8, 1.6, 2.4];

export interface Vehicle {
  id: number;
  kind: RideKind;
  home: { x: number; z: number; yaw: number };
  x: number;
  z: number;
  yaw: number;
  /** When it was left away from its stand, s; null at home. */
  leftAt: number | null;
  ridden: boolean;
  checked: boolean;
}

export function createRideStands(s: Session) {
  const vehicles: Vehicle[] = STANDS.flatMap((stand, n) =>
    STAND_ROW.map((kind, i) => {
      const home = standPlace(stand, i);
      return {
        id: n * STAND_ROW.length + i,
        kind,
        home,
        ...home,
        leftAt: null,
        ridden: false,
        checked: false,
      };
    }),
  );
  const shapes = new Map<RideKind, RideShape>();
  const parked = new Map<RideKind, ReturnType<typeof createParkedRides>>();
  let asked = false;
  let next = 0;
  let shown = true;

  const load = (): void => {
    if (asked) return;
    asked = true;
    for (const kind of RIDE_KINDS)
      void loadRideShape(s.scene, kind)
        .then(shape => {
          if (s.scene.isDisposed) return;
          shapes.set(kind, shape);
          parked.set(kind, createParkedRides(s.scene, kind, shape));
          next = 0;
        })
        .catch((error: unknown) => console.warn(`rides: ${String(error)}`));
  };
  s.onDispose(() => parked.forEach(p => p.dispose()));

  /** The map may have changed since the list was made: nobody waits inside a wall or in water. */
  const settle = (vehicle: Vehicle): void => {
    const { collision, water } = s;
    if (vehicle.checked || !collision) return;
    const { x, z, yaw } = vehicle.home;
    for (const back of SHIFTS_M) {
      const at = { x: x + Math.sin(yaw) * back, z: z + Math.cos(yaw) * back };
      if (!collision.isClear(at.x, at.z, 0.45)) continue;
      const surface = water?.surfaceAt(at.x, at.z) ?? null;
      if (surface !== null && surface > collision.heightAt(at.x, at.z)) continue;
      Object.assign(vehicle.home, at);
      if (vehicle.leftAt === null) Object.assign(vehicle, at);
      vehicle.checked = true;
      return;
    }
  };

  const near = (x: number, z: number, radius: number): Vehicle[] =>
    vehicles.filter(v => !v.ridden && (v.x - x) ** 2 + (v.z - z) ** 2 < radius * radius);

  return {
    vehicles,
    shapes,
    near,
    setShown(on: boolean): void {
      shown = on;
      parked.forEach(p => p.setShown(on));
    },
    /** Once a frame. */
    frame(): void {
      const eye = s.scene.activeCamera?.globalPosition;
      const walker = s.walker;
      const now = performance.now() / 1000;
      if (!eye || !walker || !s.collision || now < next || !shown) return;
      next = now + REDRAW_S;
      for (const v of vehicles)
        if (
          v.leftAt !== null &&
          !v.ridden &&
          now - v.leftAt > HOME_AFTER_S &&
          Math.hypot(v.x - eye.x, v.z - eye.z) > HOME_UNSEEN_M
        ) {
          Object.assign(v, v.home);
          v.leftAt = null;
        }
      const close = near(eye.x, eye.z, DRAW_M);
      if (close.length) load();
      for (const v of close) settle(v);
      for (const [kind, mesh] of parked)
        mesh.set(
          close
            .filter(v => v.kind === kind)
            .map(({ x, z, yaw }) => ({ x, y: walker.groundAt(x, z), z, yaw })),
        );
    },
  };
}
