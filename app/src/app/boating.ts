// The rowing boats on the river banks: drawn when the player is near, boarded and left with G.
import { seasonNow } from '../season/state';
import rows from '../drive/boats.json';
import { beachBoat, type BoatSpot } from '../drive/boat-spots';
import { findExitPlacement } from '../drive/onfoot';
import { createBoatMesh, type BoatMesh } from '../render/boat-mesh';
import { createBoatSite, type BoatSite, type Launch } from '../site/boat/boat-site';
import { mountHud, unmountHud } from '../ui/hud-regions';
import type { Session } from './session';
import { homeOnly } from './town';

const SPOTS: readonly BoatSpot[] = homeOnly(rows);
const DRAW_M = 260;
const FORGET_M = 340;
/** Reach from the keel line, and how far that line goes from the middle to either end, m. */
const BOARD_M = 2.2;
const KEEL_M = 1.7;
/** The floor boards ride this far above the water, m. */
const FLOOR_M = 0.05;
/** How far back from the bank the push takes the boat, m. */
const PUSH_M = 4;
/** A boat out of the water lies on the ground, tilted up the bank, rad. */
const BEACH_PITCH_RAD = 0.07;
const DRY_EXIT_M = 4.5;

interface Boat {
  spot: BoatSpot;
  x: number;
  z: number;
  yaw: number;
  mesh: BoatMesh;
  beached: boolean;
}

export interface Boating {
  /** A boat within reach of a walker at (x, z). */
  near(x: number, z: number): boolean;
  aboard(): boolean;
  board(): void;
  leave(): void;
  /** For scripts: the boats drawn now, and the water over the ground there, m. */
  list(): { x: number; z: number; yaw: number; spotX: number; spotZ: number; river: string }[];
  depthAt(x: number, z: number): number;
  /** Once a frame. */
  frame(): void;
}

export function createBoating(s: Session): Boating {
  const boats = new Map<BoatSpot, Boat>();
  let ridden: { boat: Boat; site: BoatSite } | null = null;
  let closest: Boat | null = null;
  let notice = 0;
  const hint = document.createElement('div');
  hint.id = 'bell-boat-hint';
  hint.className = 'bell-chip';
  hint.style.display = 'none';
  mountHud(hint, 'bottom');
  s.onDispose(() => {
    unmountHud(hint);
    for (const { mesh } of boats.values()) mesh.dispose();
  });

  /** The ground as drawn, river bed included; the terrain grid does not know the bed. */
  const ground = (x: number, z: number): number | null => s.surfaceIndex.heightAt(x, z);
  /** Water over the ground, m; 0 where dry or not loaded yet. */
  const depth = (x: number, z: number): number => {
    const water = s.water?.surfaceAt(x, z) ?? null;
    const bed = ground(x, z);
    // No water surface is land, never better for a hull than a flooded edge.
    return water === null || bed === null ? -1 : water - bed;
  };
  const floorY = (x: number, z: number): number => {
    const water = s.water?.surfaceAt(x, z) ?? null;
    const bed = ground(x, z) ?? s.collision!.heightAt(x, z);
    return water === null ? bed : Math.max(bed, water + FLOOR_M);
  };

  const draw = (boat: Boat, stroke: number): void => {
    const { root } = boat.mesh;
    root.position.set(boat.x, floorY(boat.x, boat.z), boat.z);
    root.rotation.set(boat.beached ? BEACH_PITCH_RAD : 0, boat.yaw, 0);
    boat.mesh.oars(stroke, ridden?.boat !== boat || ridden.site.phase() !== 'row');
  };

  /** Boats come and go round the camera; a boat appears once its river is loaded. */
  const stream = (x: number, z: number): void => {
    // Ice: the boats are taken in for the winter.
    if (seasonNow.winter) {
      for (const [spot, boat] of boats) {
        if (ridden?.boat === boat) continue;
        boat.mesh.dispose();
        boats.delete(spot);
      }
      return;
    }
    for (const spot of SPOTS) {
      const boat = boats.get(spot);
      const far = Math.hypot((boat?.x ?? spot.x) - x, (boat?.z ?? spot.z) - z);
      if (boat && far > FORGET_M && ridden?.boat !== boat) {
        boat.mesh.dispose();
        boats.delete(spot);
      } else if (!boat && far < DRAW_M) {
        const at = beachBoat(spot, depth, (bx, bz) => s.collision!.isClear(bx, bz, 0.6));
        if (!at) continue;
        const made = { spot, ...at, mesh: createBoatMesh(s.scene), beached: true };
        boats.set(spot, made);
        draw(made, 0);
      }
    }
  };

  /** Back into the river and along it, away from the bank the boat lies on. */
  const launchOf = ({ spot, x, z }: Boat): Launch | null => {
    const toX = spot.x - x;
    const toZ = spot.z - z;
    const length = Math.hypot(toX, toZ);
    if (length < 0.1) return null;
    const far = Math.min(PUSH_M, length);
    return {
      x: x + (toX / length) * far,
      z: z + (toZ / length) * far,
      yaw: Math.atan2(-spot.tx, -spot.tz),
    };
  };

  const finish = (): void => {
    if (!ridden) return;
    const { boat, site } = ridden;
    boat.x = site.boat.x;
    boat.z = site.boat.z;
    boat.yaw = site.boat.yaw;
    ridden = null;
    s.playerCamera.body.hold(null);
    s.playerCamera.borrow(null);
    draw(boat, 0);
  };

  const prompt = (): string => {
    if (ridden) {
      if (ridden.site.phase() !== 'row') return '';
      return notice > performance.now()
        ? 'Спершу причаль до берега'
        : 'W — гребти · S — назад · A/D — повертати · G — вийти на берег';
    }
    return closest ? 'G — сісти в човен' : '';
  };

  return {
    near(x, z) {
      closest = null;
      for (const boat of boats.values()) {
        // From the nearest point of the hull: the bow is what a walker on the bank comes to.
        const fx = -Math.sin(boat.yaw);
        const fz = -Math.cos(boat.yaw);
        const along = Math.max(-KEEL_M, Math.min(KEEL_M, (x - boat.x) * fx + (z - boat.z) * fz));
        if (Math.hypot(x - boat.x - fx * along, z - boat.z - fz * along) <= BOARD_M) closest = boat;
      }
      return closest !== null;
    },
    aboard: () => ridden !== null,
    list: () =>
      [...boats.values()].map(({ x, z, yaw, spot }) => ({
        x,
        z,
        yaw,
        spotX: spot.x,
        spotZ: spot.z,
        river: spot.river,
      })),
    depthAt: depth,
    board() {
      const boat = closest;
      if (!boat || ridden || !s.walker || !s.current) return;
      const { x, z, yaw } = s.walker.get();
      const site = createBoatSite(
        { x: boat.x, z: boat.z, yaw: boat.yaw, speed: 0, stroke: 0 },
        { depth, floorY },
        { x, z, yaw },
        boat.beached ? launchOf(boat) : null,
      );
      s.emotes?.stop();
      s.site = site;
      s.previous = s.current = site.get();
      ridden = { boat, site };
      boat.beached = false;
      s.playerCamera.body.preload();
      s.playerCamera.borrow('orbit');
      s.input.setLook(boat.yaw, -0.3);
    },
    leave() {
      if (!ridden || ridden.site.phase() !== 'row' || !s.collision) return;
      const { x, z, yaw } = ridden.site.boat;
      const bank = findExitPlacement(
        s.collision,
        s.water,
        { x, z, yaw, halfLength: 1.9, halfWidth: 0.75 },
        DRY_EXIT_M,
        // A dry bank by the ground as drawn: the shared check does not know the river bed.
        (bx, bz) => ground(bx, bz) !== null && depth(bx, bz) <= 0.15,
      );
      if (bank) ridden.site.disembark(bank);
      else notice = performance.now() + 2500;
    },
    frame() {
      if (!s.collision || !s.water) return;
      const eye = s.scene.activeCamera?.globalPosition;
      if (eye) stream(eye.x, eye.z);
      // The river froze under the boat: step out onto the ice where it stands.
      if (ridden && seasonNow.winter && ridden.site.phase() === 'row') {
        const { x, z, yaw } = ridden.site.boat;
        ridden.site.disembark({ x, z, yaw });
      }
      // Left the site: climbed out, or moved away by the map.
      if (ridden && s.site !== ridden.site) finish();
      if (ridden) {
        const { boat, site } = ridden;
        const turned = site.boat.yaw - boat.yaw;
        const look = s.input.getLook();
        // The view turns with the boat.
        if (turned !== 0) s.input.setLook(look.yaw + turned, look.pitch);
        Object.assign(boat, { x: site.boat.x, z: site.boat.z, yaw: site.boat.yaw });
        s.playerCamera.body.hold(site.moment());
        draw(boat, site.boat.stroke);
      }
      const text = s.walk && !s.editor ? prompt() : '';
      if (hint.textContent !== text) hint.textContent = text;
      hint.style.display = text ? '' : 'none';
    },
  };
}
