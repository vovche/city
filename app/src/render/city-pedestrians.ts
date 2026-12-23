// Okhtyrka pedestrian visuals: cheap crowd LOD meshes around the viewer with a
// near MakeHuman LOD for the closest few (hysteresis swap). Movement, spawning
// and district density live in the pure pedestrian-sim module.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { CityCollision } from '../drive/city-collision';
import type { MovingBody } from '../drive/impact-geometry';
import { loadBodyTemplate, loadCrowdTemplate } from './avatars/people-assets';
import type { NpcLook } from './avatars/people-looks';
import { PEOPLE_VARIANTS, type PeopleVariant } from './avatars/people-variants';
import { createGroundProbe } from './pedestrian-ground';
import { createPedestrianSim, type PedestrianSim, type SimPed } from './pedestrian-sim';
import type { PedestrianSurface } from './pedestrian-network';
import { createCrowdPool } from './crowd-pool';
import {
  createNearVisual,
  pedestrianHeight,
  placePedestrian,
  type PedestrianVisual,
} from './pedestrian-visual';

const NEAR_ENTER_M = 9;
const NEAR_EXIT_M = 14;
const NEAR_MAX = 4;

interface Entry {
  id: number;
  variantId: number;
  look: NpcLook;
  active: boolean;
  visual: PedestrianVisual | null;
  crowdPending: boolean;
  nearPending: boolean;
}

export interface PedestrianDebug {
  count: number;
  visible: number;
  near: number;
  density: number;
  target: number;
  forced: number | null;
  slots: {
    id: number;
    variantId: number;
    look: NpcLook;
    lod: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    down: boolean;
  }[];
}

export interface CityPedestrians {
  update(
    dt: number,
    viewerX: number,
    viewerZ: number,
    viewerYaw: number,
    /** Sweeps of moving vehicles during this step; contact knocks people down. */
    vehicles?: readonly MovingBody[],
    /** Footprint of the stationary player car: nobody walks or stands up into it. */
    stoppedCar?: MovingBody | null,
  ): void;
  count(): number;
  snapshot(): PedestrianDebug;
  /** Test/perf seam: force N pedestrians across the camera view, null restores density. */
  force(count: number | null): void;
  dispose(): void;
}

export function createCityPedestrians(
  scene: Scene,
  collision: CityCollision,
  surface: PedestrianSurface,
): CityPedestrians {
  const groundProbe = createGroundProbe(scene);
  const sim: PedestrianSim = createPedestrianSim(
    collision,
    surface,
    groundProbe.isWalkable,
    groundProbe.surfaceYAt,
  );
  const crowd = createCrowdPool(scene);
  const entries = new Map<number, Entry>();
  const viewer = { x: 0, z: 0, yaw: 0 };
  let timeS = 0;
  let disposed = false;

  const variantOf = (entry: Entry): PeopleVariant => PEOPLE_VARIANTS[entry.variantId]!;

  const nearCount = (): number => {
    let count = 0;
    for (const entry of entries.values()) {
      if (entry.active && entry.visual?.kind === 'near') count++;
    }
    return count;
  };

  const poseEntry = (entry: Entry, ped: SimPed): void => {
    const visual = entry.visual;
    if (!visual) return;
    placePedestrian(visual.root, ped, ped.yaw, pedestrianHeight(variantOf(entry)), ped.knock);
    visual.pose({
      distanceWalked: ped.distanceWalked,
      time: timeS + ped.timeOffset,
      moving: !ped.knock,
      running: ped.running,
    });
  };

  const removeEntry = (entry: Entry): void => {
    entry.active = false;
    entry.visual?.dispose();
    entry.visual = null;
    entries.delete(entry.id);
  };

  const clearEntries = (): void => {
    for (const entry of [...entries.values()]) removeEntry(entry);
  };

  const requestCrowdVisual = (entry: Entry): void => {
    if (entry.crowdPending || disposed || !entry.active) return;
    entry.crowdPending = true;
    loadCrowdTemplate(scene, entry.variantId, entry.look)
      .then(container => {
        entry.crowdPending = false;
        if (disposed || !entry.active || entries.get(entry.id) !== entry) return;
        if (entry.visual?.kind === 'crowd') return;
        const ped = sim.get(entry.id);
        if (!ped) return;
        if (
          entry.visual?.kind === 'near' &&
          Math.hypot(ped.x - viewer.x, ped.z - viewer.z) <= NEAR_EXIT_M
        ) {
          return;
        }
        const visual = crowd.take(container, variantOf(entry), `ped-${entry.id}`);
        const old = entry.visual;
        entry.visual = visual;
        poseEntry(entry, ped);
        old?.dispose();
      })
      .catch(() => {
        entry.crowdPending = false;
      });
  };

  const requestNearVisual = (entry: Entry): void => {
    if (entry.nearPending || entry.visual?.kind === 'near' || nearCount() >= NEAR_MAX) return;
    entry.nearPending = true;
    loadBodyTemplate(scene, entry.variantId)
      .then(() => {
        entry.nearPending = false;
        if (disposed || !entry.active || entries.get(entry.id) !== entry) return;
        if (entry.visual?.kind === 'near' || nearCount() >= NEAR_MAX) return;
        const current = sim.get(entry.id);
        if (!current) return;
        if (Math.hypot(current.x - viewer.x, current.z - viewer.z) > NEAR_EXIT_M) return;
        const visual = createNearVisual(
          scene,
          variantOf(entry),
          entry.look,
          `ped-near-${entry.id}`,
        );
        const old = entry.visual;
        entry.visual = visual;
        poseEntry(entry, current);
        old?.dispose();
      })
      .catch(() => {
        entry.nearPending = false;
      });
  };

  const syncEntries = (): void => {
    for (const ped of sim.values()) {
      let entry = entries.get(ped.id);
      if (!entry) {
        entry = {
          id: ped.id,
          variantId: ped.variantId,
          look: ped.look,
          active: true,
          visual: null,
          crowdPending: false,
          nearPending: false,
        };
        entries.set(ped.id, entry);
        requestCrowdVisual(entry);
      }
      if (entry.variantId !== ped.variantId) {
        entry.variantId = ped.variantId;
        entry.look = ped.look;
      }
      const dist = Math.hypot(ped.x - viewer.x, ped.z - viewer.z);
      if (entry.visual?.kind === 'near') {
        if (dist > NEAR_EXIT_M && !entry.crowdPending) requestCrowdVisual(entry);
      } else if (dist < NEAR_ENTER_M && !entry.nearPending && nearCount() < NEAR_MAX) {
        requestNearVisual(entry);
      } else if (!entry.visual && !entry.crowdPending) {
        requestCrowdVisual(entry);
      }
      poseEntry(entry, ped);
    }
    for (const entry of [...entries.values()]) {
      if (!sim.get(entry.id)) removeEntry(entry);
    }
  };

  const snapshot = (): PedestrianDebug => {
    const info = sim.info();
    const camera = scene.activeCamera;
    const forward = camera?.getDirection(new Vector3(0, 0, -1)) ?? new Vector3(0, 0, 1);
    const camPos = camera?.position ?? Vector3.Zero();
    const aspect = camera ? scene.getEngine().getAspectRatio(camera) : 16 / 9;
    const tanV = camera ? Math.tan(camera.fov / 2) : 0.5;
    const tanH = tanV * aspect;
    const up = new Vector3(0, 1, 0);
    const right = Vector3.Cross(forward, up).normalize();
    const camUp = Vector3.Cross(right, forward).normalize();
    let visible = 0;
    let near = 0;
    const slots: PedestrianDebug['slots'] = [];
    for (const ped of sim.values()) {
      const entry = entries.get(ped.id);
      const kind = entry?.visual?.kind ?? (entry?.nearPending ? 'near-pending' : 'none');
      if (kind === 'near') near++;
      if (entry?.visual) {
        const height = pedestrianHeight(PEOPLE_VARIANTS[ped.variantId]!);
        const world = new Vector3(ped.x, ped.y + height * 0.55, ped.z);
        const toPoint = world.subtract(camPos);
        const depth = Vector3.Dot(toPoint, forward);
        if (camera && depth > 0.2) {
          const hOff = Math.abs(Vector3.Dot(toPoint, right));
          const vOff = Math.abs(Vector3.Dot(toPoint, camUp));
          if (hOff <= depth * tanH && vOff <= depth * tanV) visible++;
        }
      }
      slots.push({
        id: ped.id,
        variantId: ped.variantId,
        look: ped.look,
        lod: kind,
        x: Math.round(ped.x * 10) / 10,
        y: Math.round(ped.y * 100) / 100,
        z: Math.round(ped.z * 10) / 10,
        yaw: Math.round(ped.yaw * 100) / 100,
        down: ped.knock !== null,
      });
    }
    return {
      count: sim.count(),
      visible,
      near,
      density: info.density,
      target: info.target,
      forced: info.forced,
      slots,
    };
  };

  return {
    update(dt, viewerX, viewerZ, viewerYaw, vehicles, stoppedCar): void {
      if (disposed) return;
      const step = Math.min(0.1, Math.max(0, Number.isFinite(dt) ? dt : 0));
      timeS += step;
      viewer.x = viewerX;
      viewer.z = viewerZ;
      viewer.yaw = viewerYaw;
      sim.update(step, viewerX, viewerZ, viewerYaw, vehicles, stoppedCar);
      syncEntries();
    },
    count: () => sim.count(),
    snapshot,
    force(count: number | null): void {
      if (disposed) return;
      if (count !== null) clearEntries();
      sim.force(count);
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      clearEntries();
      crowd.dispose();
      sim.dispose();
    },
  };
}
