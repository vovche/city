// Free-drive experiment for the Okhtyrka OSM world: a normal-size arcade car with a chase camera.
// It is deliberately independent of the walk/race simulation: the city package has no nav graph
// or vehicle colliders, so the car samples the DEM height grid and pushes out of building and
// parked-car OBBs through the shared city collision index (city-collision.ts).
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import type { Scene } from '@babylonjs/core/scene';
import { createDriveHud, type DriveHudOptions } from './drive-hud';
import {
  createCityCollision,
  createNearProbe,
  type CityCollision,
  type NearProbe,
} from './city-collision';
import { mountHud, unmountHud } from '../ui/hud-regions';
import { SURFACE_CLEARANCE_M } from './car-ground';
import type { SurfaceHeightSource } from './surface-index';

export { createNearProbe, type NearProbe };

export interface DriveSurface {
  spawn: { x: number; z: number; yaw: number };
  terrain: { x0: number; z0: number; cell: number; n: number; heights: number[][] };
  /** [x0,z0,x1,z1,x2,z2,x3,z3,base,top] corners of the minimum rotated rectangle */
  buildings: number[][];
  /** [buildingIndex, x0,z0,x1,z1,x2,z2,x3,z3] tight convex parts; absent in older packages. */
  buildingParts?: number[][];
  /** [cx, cz, tx, tz, length, width] parked cars, tx/tz along the body; absent in older packages. */
  cars?: number[][];
  /** City centrelines and their optional parallel B1 way identifiers. */
  roads?: [string, number[][]][];
  roadIds?: (string | null)[];
  /** [street name, [[x,z], …]] for the HUD street label; absent in older packages. */
  streets?: [string, number[][]][];
  /** [cx, cz, halfLength, halfWidth, angle] of speed bumps; absent in older packages. */
  bumps?: number[][];
  /** [halfWidth, x,z,height, …] bridge decks/ramps; absent in older packages. */
  bridges?: number[][];
  /** DEM grid of the outer 15.6 km region, used outside the detailed city terrain. */
  regionTerrain?: { x0: number; z0: number; cell: number; n: number; heights: number[][] };
  /** Low-detail outer-region building OBBs, same row shape as `buildings`. */
  regionBuildings?: number[][];
  /** Low-detail outer-region road centrelines, same row shape as `roads`. */
  regionRoads?: [string, number[][]][];
  /** Named outer streets for the HUD street label. */
  regionStreets?: [string, number[][]][];
  /** Bounds of the minimap image covering the whole 15.6 km region. */
  map?: { x0: number; z0: number; size: number; px: number };
}

/** Called once per barrier arm whose ground footprint overlaps the query box. */
export type ArmVisitor = (
  slot: number,
  crossingId: string,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  /** True once the arm is (nearly) horizontal; only then it blocks the car. */
  down: boolean,
) => void;

/** Dynamic obstacles the car must respect: lowered level-crossing arms. Allocation-free. */
export interface DynamicObstacles {
  /** Visits every arm (hinge → tip, in world x/z) whose bounding box meets the query box. */
  forEachArm(minX: number, minZ: number, maxX: number, maxZ: number, visit: ArmVisitor): void;
  /** True when (x, z) lies on the deck of the crossing that owns arm `slot` (between its arms). */
  onDeck(slot: number, x: number, z: number): boolean;
}

export interface DriveMode {
  /** Installs (or removes with null) the lowered-arm provider; may happen after the drive began. */
  setObstacles(obstacles: DynamicObstacles | null): void;
  /** Moves the car; throttle/steer are −1…1, boost is Shift. */
  update(dt: number, throttle: number, steer: number, boost: boolean): void;
  /** Chase camera; call instead of the walking camera while active. */
  applyCamera(camera: TargetCamera, dt: number): void;
  /** Current pose for parking the car on exit. */
  pose(): { x: number; y: number; z: number; yaw: number; speed: number };
  /** Parked-car and speed-bump colliders count only where the probe says the tile is near; null = everywhere. */
  setNearProbe(probe: NearProbe | null): void;
  /** Puts the car on the ground at an arbitrary point (boarded car pose). */
  place(x: number, z: number, yaw: number): void;
  setActive(active: boolean): void;
  dispose(): void;
}

const CAR_RADIUS = 1.35;
/** A lowered arm stops the car body (half of the 4.3 m length plus the arm), not just the hull circle. */
const ARM_RADIUS = 2.2;
/** Points tested along one step's movement; a step is at most ~0.7 m, so ~9 cm apart. */
const SWEEP_SAMPLES = 8;
/** City speeds: 120 km/h cruising, 250 km/h with Shift. */
const MAX_FORWARD = 120 / 3.6;
const MAX_BOOST = 250 / 3.6;
/** The collision sweep resolves ~0.7 m per movement sample; faster frames are split into substeps. */
const MAX_STEP_M = 0.7;
const MAX_SUBSTEPS = 8;
const MAX_REVERSE = 7;
const ACCEL = 14;
const BOOST_ACCEL = 20;
const BRAKE = 18;
const DRAG = 0.7;
const TURN_RATE = 1.35;
/** The asphalt sits a few centimetres above the DEM; keep the wheels on the road surface. */
const ROAD_LIFT = 0.2;

export async function loadDriveSurface(url: string): Promise<DriveSurface> {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`drive.json: HTTP ${response.status}`);
  return parseDriveSurface(await response.json());
}

export function parseDriveSurface(raw: unknown): DriveSurface {
  const value = raw as Partial<DriveSurface>;
  const t = value.terrain;
  if (!t || !Array.isArray(t.heights) || t.heights.length !== t.n + 1) {
    throw new Error('drive.json: terrain grid is missing or malformed');
  }
  if (!value.spawn || !Array.isArray(value.buildings)) {
    throw new Error('drive.json: spawn or buildings are missing');
  }
  const region = value.regionTerrain;
  if (
    region !== undefined &&
    (!region ||
      !Array.isArray(region.heights) ||
      region.heights.length !== region.n + 1 ||
      !region.heights.every(row => Array.isArray(row) && row.length === region.n + 1))
  ) {
    throw new Error('drive.json: regionTerrain grid is malformed');
  }
  return value as DriveSurface;
}

interface DriveOptions {
  hud?: boolean;
  /** Rejects a resolved substep before its position and heading are committed. */
  canMove?: (x: number, z: number, yaw: number) => boolean;
}

export function createDriveMode(
  scene: Scene,
  surface: DriveSurface,
  sharedCollision?: CityCollision,
  hudOptions?: DriveHudOptions,
  groundSurface: SurfaceHeightSource | null = null,
  { hud: showHud = true, canMove }: DriveOptions = {},
): DriveMode {
  const collision = sharedCollision ?? createCityCollision(surface);
  const heightAt = (x: number, z: number): number => collision.heightAt(x, z);
  /** Rendered road/track surface under the car, falling back to DEM + ROAD_LIFT. */
  const supportAt = (x: number, z: number): number => {
    const rendered = groundSurface?.heightAt(x, z) ?? null;
    return rendered !== null ? rendered + SURFACE_CLEARANCE_M : heightAt(x, z) + ROAD_LIFT;
  };
  let nearProbe: NearProbe | null = null;

  // Lowered level-crossing arms. Rule: a crossing blocks the car only if the car was OUTSIDE
  // it when its arms came down (or when the car first met them). A car that is on the deck
  // between the arms, or within an arm's stopping radius, at that moment is exempt from ALL
  // arms of that crossing until it has left the deck and every arm's radius; it can then
  // leave through either arm and is blocked again only after it has fully cleared. The arm
  // footprint is static in 2D, so a car approaching from outside is stopped at ARM_RADIUS from
  // the hinge→tip segment, using the whole movement segment.
  let obstacles: DynamicObstacles | null = null;
  interface CrossingState {
    /** Arm phase of the last visit; a gap means the car was far away (state resets). */
    phase: number;
    anyDown: boolean;
    wasDown: boolean;
    exempt: boolean;
    /** The car was on the deck or inside an arm radius during the last phase. */
    hold: boolean;
  }
  const crossingStates = new Map<string, CrossingState>();
  let armPhase = 0;
  let armMoved = false;
  let sx = 0;
  let sz = 0;
  let ex = 0;
  let ez = 0;
  let cpx = 0;
  let cpz = 0;
  /** Closest point of segment a→b to (px, pz) goes to cpx/cpz; returns the distance. */
  const closestOnSegment = (
    px: number,
    pz: number,
    ax: number,
    az: number,
    bx: number,
    bz: number,
  ): number => {
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? Math.min(Math.max(((px - ax) * dx + (pz - az) * dz) / l2, 0), 1) : 0;
    cpx = ax + dx * t;
    cpz = az + dz * t;
    return Math.hypot(px - cpx, pz - cpz);
  };
  const visitArm: ArmVisitor = (slot, id, ax, az, bx, bz, down) => {
    let st = crossingStates.get(id);
    if (!st) {
      st = { phase: -10, anyDown: false, wasDown: false, exempt: false, hold: false };
      crossingStates.set(id, st);
    }
    if (st.phase !== armPhase) {
      // First arm of this crossing visited in this step.
      if (st.phase !== armPhase - 1) {
        st.exempt = false;
        st.wasDown = false;
      } else {
        st.wasDown = st.anyDown;
        if (st.exempt && !st.hold) st.exempt = false;
      }
      st.hold = false;
      st.anyDown = false;
      st.phase = armPhase;
    }
    if (!down) {
      st.exempt = false;
      return;
    }
    st.anyDown = true;
    let d0 = closestOnSegment(sx, sz, ax, az, bx, bz);
    const inside = d0 < ARM_RADIUS || obstacles!.onDeck(slot, sx, sz);
    if (inside) {
      st.hold = true;
      if (!st.wasDown) st.exempt = true;
    }
    if (st.exempt) return;
    if (d0 < ARM_RADIUS) {
      // Shoved against the arm by something else: step out along the normal first.
      const nx = d0 > 1e-5 ? (sx - cpx) / d0 : 0;
      const nz = d0 > 1e-5 ? (sz - cpz) / d0 : 1;
      sx = cpx + nx * ARM_RADIUS;
      sz = cpz + nz * ARM_RADIUS;
      d0 = ARM_RADIUS;
      armMoved = true;
    }
    // Sweep the movement segment so a fast car cannot tunnel through the thin arm.
    for (let i = 1; i <= SWEEP_SAMPLES; i++) {
      const t = i / SWEEP_SAMPLES;
      const px = sx + (ex - sx) * t;
      const pz = sz + (ez - sz) * t;
      if (closestOnSegment(px, pz, ax, az, bx, bz) >= ARM_RADIUS) continue;
      const back = (i - 1) / SWEEP_SAMPLES;
      ex = sx + (ex - sx) * back;
      ez = sz + (ez - sz) * back;
      armMoved = true;
      return;
    }
  };
  /** Clamps the move (x0,z0)→(x1,z1) against lowered arms; stopped = true when one blocked it. */
  const collideArms = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
  ): { x: number; z: number; stopped: boolean } => {
    armResult.x = x1;
    armResult.z = z1;
    armResult.stopped = false;
    if (!obstacles) return armResult;
    sx = x0;
    sz = z0;
    ex = x1;
    ez = z1;
    armMoved = false;
    armPhase++;
    const m = ARM_RADIUS + 0.5;
    obstacles.forEachArm(
      Math.min(x0, x1) - m,
      Math.min(z0, z1) - m,
      Math.max(x0, x1) + m,
      Math.max(z0, z1) + m,
      visitArm,
    );
    armResult.x = ex;
    armResult.z = ez;
    armResult.stopped = armMoved;
    return armResult;
  };
  const armResult = { x: 0, z: 0, stopped: false };

  const bridges = (surface.bridges ?? []).map(row => {
    const halfWidth = row[0] as number;
    // Older packages nested the profile as row[1]; accept both shapes.
    const nested = row[1] as unknown;
    const flat = Array.isArray(nested) ? (nested as number[]) : row;
    const start = Array.isArray(nested) ? 0 : 1;
    const points: { x: number; z: number; h: number }[] = [];
    for (let i = start; i + 2 < flat.length; i += 3) {
      points.push({ x: flat[i]!, z: flat[i + 1]!, h: flat[i + 2]! });
    }
    return { halfWidth, points };
  });
  /** Height of a bridge deck/ramp under the car, or null when it is on open ground. */
  const bridgeHeightAt = (x: number, z: number): number | null => {
    let best: number | null = null;
    for (const bridge of bridges) {
      for (let i = 1; i < bridge.points.length; i++) {
        const a = bridge.points[i - 1]!;
        const b = bridge.points[i]!;
        const ex = b.x - a.x;
        const ez = b.z - a.z;
        const lengthSq = ex * ex + ez * ez;
        if (lengthSq < 1e-6) continue;
        const t = Math.min(Math.max(((x - a.x) * ex + (z - a.z) * ez) / lengthSq, 0), 1);
        const px = a.x + ex * t;
        const pz = a.z + ez * t;
        const distance = Math.hypot(x - px, z - pz);
        if (distance > bridge.halfWidth + 0.6) continue;
        const h = a.h + (b.h - a.h) * t;
        if (best === null || h > best) best = h;
      }
    }
    return best;
  };

  const bumps = (surface.bumps ?? []).map(row => {
    const [cx, cz, halfLength, halfWidth, angle] = row as [number, number, number, number, number];
    const ux = Math.cos(angle);
    const uz = Math.sin(angle);
    return { cx, cz, ux, uz, vx: -uz, vz: ux, hu: halfLength, hv: halfWidth };
  });

  let x = surface.spawn.x;
  let z = surface.spawn.z;
  let yaw = surface.spawn.yaw;
  let speed = 0;
  let y = supportAt(x, z);
  let active = false;

  const hud = showHud ? createDriveHud(surface, hudOptions) : null;
  const hint = showHud ? document.createElement('div') : null;
  if (hint) {
    hint.id = 'bell-drive-hint';
    hint.className = 'bell-chip';
    hint.textContent = 'W/S — газ і гальма · A/D — кермо · Shift — прискорення · G — вийти';
    hint.style.display = 'none';
    mountHud(hint, 'bottom');
  }

  let camX = 0;
  let camY = 0;
  let camZ = 0;
  let camReady = false;

  const applyCamera = (camera: TargetCamera, dt: number): void => {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const wantX = x - fx * 9.2;
    const wantZ = z - fz * 9.2;
    const wantY = y + 3.5;
    const ground = heightAt(wantX, wantZ) + 0.8;
    const k = camReady ? 1 - Math.exp(-dt * 6.5) : 1;
    camX += (wantX - camX) * k;
    camY += (Math.max(wantY, ground) - camY) * k;
    camZ += (wantZ - camZ) * k;
    camReady = true;
    camera.position.set(camX, camY, camZ);
    camera.setTarget(new Vector3(x + fx * 6, y + 1.1, z + fz * 6));
  };

  return {
    update(dt, throttle, steer, boost) {
      if (!active) return;
      const step = Math.min(dt, 0.05);
      const top = boost ? MAX_BOOST : MAX_FORWARD;
      // At 250 km/h a 0.05 s frame covers ~3.5 m. Split it so the building push-out and the
      // crossing-arm sweep keep their ~0.7 m resolution and nothing is jumped over.
      const substeps = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil((top * step) / MAX_STEP_M)));
      const sub = step / substeps;
      for (let i = 0; i < substeps; i++) {
        if (throttle > 0) {
          if (speed < 0) speed = Math.min(0, speed + BRAKE * sub);
          else speed += throttle * (boost ? BOOST_ACCEL : ACCEL) * (1 - speed / top) * sub;
        } else if (throttle < 0) {
          if (speed > 0.2) speed = Math.max(0, speed - BRAKE * sub);
          else speed = Math.max(-MAX_REVERSE, speed - 5 * sub);
        } else {
          speed *= Math.exp(-DRAG * sub);
        }
        speed = Math.min(Math.max(speed, -MAX_REVERSE), top);
        const grip = Math.min(1, Math.abs(speed) / 7);
        const reverse = speed < 0 ? -1 : 1;
        const nextYaw =
          yaw - steer * reverse * TURN_RATE * grip * Math.min(1, Math.abs(speed) / 1.5) * sub;
        const fx = -Math.sin(nextYaw);
        const fz = -Math.cos(nextYaw);
        const result = collision.collideCircle(
          x + fx * speed * sub,
          z + fz * speed * sub,
          CAR_RADIUS,
        );
        if (result.hit) speed *= Math.exp(-7 * sub);
        const arms = collideArms(x, z, result.x, result.z);
        if (arms.stopped) {
          // Only the part of the speed that pushes into the arm is lost; reversing stays free.
          speed = Math.abs(speed) < 0.5 ? 0 : speed * 0.1;
        }
        if (canMove && !canMove(arms.x, arms.z, nextYaw)) {
          speed = 0;
          break;
        }
        yaw = nextYaw;
        x = arms.x;
        z = arms.z;
        for (const bump of bumps) {
          if (nearProbe && !nearProbe(bump.cx, bump.cz)) continue;
          const dx = x - bump.cx;
          const dz = z - bump.cz;
          const along = dx * bump.ux + dz * bump.uz;
          const across = dx * bump.vx + dz * bump.vz;
          if (Math.abs(along) <= bump.hu + 0.45 && Math.abs(across) <= bump.hv + 0.2) {
            speed = Math.min(speed, 6);
            break;
          }
        }
      }
      const deck = bridgeHeightAt(x, z);
      const targetY = deck !== null ? deck : supportAt(x, z);
      y += (targetY - y) * Math.min(1, step * 14);
      hud?.update(x, z, yaw);
    },
    applyCamera,
    setObstacles(next) {
      obstacles = next;
    },
    setNearProbe(probe) {
      nearProbe = probe;
      collision.setNearProbe(probe);
    },
    pose: () => ({ x, y, z, yaw, speed }),
    place(nextX, nextZ, nextYaw) {
      x = nextX;
      z = nextZ;
      yaw = nextYaw;
      speed = 0;
      armPhase += 2;
      y = supportAt(x, z);
      camReady = false;
    },
    setActive(next) {
      active = next;
      if (hint) hint.style.display = next ? '' : 'none';
      hud?.setActive(next);
      if (next) camReady = false;
    },
    dispose() {
      hud?.dispose();
      if (hint) unmountHud(hint);
    },
  };
}
