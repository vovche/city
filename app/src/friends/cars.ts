// Syncs shared MovedCar state between the room link, parked base cars, and the local CarFleet.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { DrivenCar, Session } from '../app/session';
import { boxFromPose, carHalfExtents } from '../drive/city-collision';
import type { Car, Denial, GameEvent, Spot } from '../net/protocol';
import type { RoomLink } from '../net/room-link';
import { CAR_KINDS, CAR_PAINTS, type CarKind } from '../traffic/car-model';
import {
  CYBER_MODEL,
  decodeCarModel,
  encodeCarModel,
  parkedKey,
  wireDriveKey,
  type CarSource,
} from './car-key';

const POSE_EPS_M = 0.05;
const YAW_EPS_RAD = 0.01;
const ADOPT_DIST_M = 0.75;
const SUBMERGED_M = 0.5;
const DENIAL_TEXT: Record<Denial, string> = {
  busy: 'Машину вже зайнято',
  often: 'Занадто часто — спробуй ще раз',
  wrong: 'Не вдалося сісти в машину',
};

export interface FriendsCars {
  reconcile(): void;
  setEnteringMesh(mesh: Mesh | null): void;
  canClaim(source: CarSource, localKey: string, mesh?: Mesh): boolean;
  onDrive(driven: DrivenCar, source: CarSource, abort?: () => void): void;
  onPark(spot: Spot, mesh?: Mesh): void;
  onWreck(): void;
  onEvent(by: number, e: GameEvent, key?: string): void;
  onDenied(id: number, why: Denial): void;
  reset(): void;
  dispose(): void;
}

interface PendingDrive {
  id: number;
  mesh: Mesh;
  abort?: () => void;
}

interface PendingPark {
  id: number;
  mesh: Mesh | null;
}

interface ResolvedCar {
  kind: CarKind;
  paint: number;
  model: string | undefined;
}

function resolveCar(s: Session, car: Car): ResolvedCar | null {
  if (!CAR_KINDS.some(k => k === car.kind)) return null;
  const count = CAR_PAINTS.length;
  const paint = ((Math.trunc(car.paint) % count) + count) % count;
  const decoded = decodeCarModel(car.model);
  const known =
    decoded === CYBER_MODEL ||
    (decoded !== '' && !!s.carLibrary?.specs.some(spec => spec.id === decoded));
  return { kind: car.kind as CarKind, paint, model: known ? decoded : undefined };
}

function indexBaseParked(s: Session): Map<string, number> {
  const index = new Map<string, number>();
  const collision = s.collision;
  if (!collision) return index;
  const slots = collision.parkedSlotCount();
  for (let i = 0; i < slots; i++) {
    const info = collision.parkedCar(i);
    if (!info) continue;
    const key = parkedKey(info.x, info.z);
    if (!index.has(key)) index.set(key, i);
  }
  return index;
}

function spotDiffers(car: { x: number; y: number; z: number; yaw: number }, spot: Spot): boolean {
  return (
    Math.hypot(car.x - spot.x, car.z - spot.z) > POSE_EPS_M ||
    Math.abs(car.y - spot.y) > POSE_EPS_M ||
    Math.abs(car.yaw - spot.yaw) > YAW_EPS_RAD
  );
}

export function createFriendsCars(
  s: Session,
  link: RoomLink,
  notify: (text: string) => void,
): FriendsCars {
  const parkedIndexByKey = indexBaseParked(s);
  const remoteFleetIds = new Map<string, number>();
  const hiddenBaseKeys = new Set<string>();
  const sharedKeys = new WeakMap<Mesh, string>();
  const pendingDrives: PendingDrive[] = [];
  const pendingParks: PendingPark[] = [];
  let enteringMesh: Mesh | null = null;

  const isEnteringId = (id: number): boolean =>
    enteringMesh !== null && !!s.fleet?.list().some(c => c.id === id && c.mesh === enteringMesh);

  const isSubmerged = (spot: Spot): boolean => {
    const surface = s.water?.surfaceAt(spot.x, spot.z) ?? null;
    return surface !== null && spot.y < surface - SUBMERGED_M;
  };

  const releaseBase = (key: string): void => {
    const idx = parkedIndexByKey.get(key);
    if (idx !== undefined) {
      s.collision?.releaseParked(idx);
      s.parkedCars?.releaseTaken(idx);
    }
    hiddenBaseKeys.delete(key);
  };

  const dropRemote = (key: string): void => {
    const id = remoteFleetIds.get(key);
    if (id === undefined) return;
    remoteFleetIds.delete(key);
    const removed = s.fleet?.remove(id) ?? null;
    s.collision?.removeRuntime(id);
    if (removed && removed.mesh !== s.drivenCar?.mesh && removed.mesh !== enteringMesh)
      removed.mesh.dispose();
  };

  const reconcile = (): void => {
    for (const key of [...hiddenBaseKeys]) {
      if (!link.cars.has(key)) releaseBase(key);
    }
    for (const key of link.cars.keys()) {
      if (hiddenBaseKeys.has(key)) continue;
      const idx = parkedIndexByKey.get(key);
      if (idx === undefined) continue;
      s.collision?.takeParked(idx);
      s.parkedCars?.markTaken(idx);
      hiddenBaseKeys.add(key);
    }
    for (const key of [...remoteFleetIds.keys()]) {
      const entry = link.cars.get(key);
      if (entry && entry.spot !== null && !isSubmerged(entry.spot)) continue;
      const id = remoteFleetIds.get(key);
      if (id !== undefined && isEnteringId(id)) continue;
      dropRemote(key);
    }
    const { fleet, collision } = s;
    if (!fleet || !collision) return;
    const applySpot = (
      car: { id: number; mesh: Mesh; x: number; y: number; z: number; yaw: number },
      spot: Spot,
      halfLength: number,
      halfWidth: number,
    ): void => {
      if (!spotDiffers(car, spot)) return;
      Object.assign(car, { x: spot.x, y: spot.y, z: spot.z, yaw: spot.yaw });
      fleet.setPose(car.mesh, spot.x, spot.y, spot.z, spot.yaw, 0);
      collision.addRuntime(car.id, boxFromPose(spot.x, spot.z, spot.yaw, halfLength, halfWidth));
    };
    const adoptedIds = new Set(remoteFleetIds.values());
    const fleetList = fleet.list();
    for (const entry of link.cars.values()) {
      const spot = entry.spot;
      if (spot === null) continue;
      // PROTOCOL_VERSION = 1 has no wreck event yet; keep the base car hidden instead of spawning it underwater.
      if (isSubmerged(spot)) continue;
      const spec = resolveCar(s, entry.car);
      if (!spec) continue;
      const modelId = spec.model ?? '';
      const { halfLength, halfWidth } = carHalfExtents(spec.kind, spec.model);
      const existingId = remoteFleetIds.get(entry.key);
      if (existingId !== undefined) {
        const car = fleetList.find(c => c.id === existingId);
        if (car && car.mesh === enteringMesh) continue;
        if (
          car &&
          car.kind === spec.kind &&
          car.paint === spec.paint &&
          (car.model ?? '') === modelId
        ) {
          applySpot(car, spot, halfLength, halfWidth);
          continue;
        }
        adoptedIds.delete(existingId);
        dropRemote(entry.key);
      }
      const match =
        fleetList.find(
          c =>
            !adoptedIds.has(c.id) &&
            c.mesh !== enteringMesh &&
            sharedKeys.get(c.mesh) === entry.key,
        ) ??
        fleetList.find(
          c =>
            !adoptedIds.has(c.id) &&
            c.mesh !== enteringMesh &&
            !sharedKeys.has(c.mesh) &&
            c.kind === spec.kind &&
            c.paint === spec.paint &&
            (c.model ?? '') === modelId &&
            Math.hypot(c.x - spot.x, c.z - spot.z) < ADOPT_DIST_M,
        );
      if (match) {
        sharedKeys.set(match.mesh, entry.key);
        remoteFleetIds.set(entry.key, match.id);
        adoptedIds.add(match.id);
        applySpot(match, spot, halfLength, halfWidth);
        continue;
      }
      const mesh = fleet.createMesh(spec.kind, spec.paint, spec.model);
      const parked = fleet.park({
        kind: spec.kind,
        paint: spec.paint,
        ...(spec.model ? { model: spec.model } : {}),
        mesh,
        x: spot.x,
        y: spot.y,
        z: spot.z,
        yaw: spot.yaw,
      });
      collision.addRuntime(parked.id, boxFromPose(spot.x, spot.z, spot.yaw, halfLength, halfWidth));
      sharedKeys.set(mesh, entry.key);
      remoteFleetIds.set(entry.key, parked.id);
      adoptedIds.add(parked.id);
    }
  };

  return {
    reconcile,
    setEnteringMesh(mesh) {
      enteringMesh = mesh;
    },
    canClaim(source, localKey, mesh) {
      const key = wireDriveKey(source, localKey, mesh ? sharedKeys.get(mesh) : undefined);
      if (key !== null) {
        const entry = link.cars.get(key);
        if (entry && entry.spot === null && entry.by !== link.you) {
          notify('Машину вже зайнято');
          return false;
        }
      }
      return true;
    },
    onDrive(driven, source, abort) {
      const key = wireDriveKey(source, driven.key, sharedKeys.get(driven.mesh));
      if (key !== null) sharedKeys.set(driven.mesh, key);
      const id = link.event({
        k: 'drive',
        car: {
          kind: driven.kind,
          paint: driven.paint,
          model: encodeCarModel(driven.model),
        },
        key,
      });
      pendingDrives.push(abort ? { id, mesh: driven.mesh, abort } : { id, mesh: driven.mesh });
    },
    onPark(spot, mesh) {
      const wasDriving = !!link.players.get(link.you)?.car || pendingDrives.length > 0;
      if (!wasDriving) return;
      const id = link.event({
        k: 'park',
        spot: { x: spot.x, y: spot.y, z: spot.z, yaw: spot.yaw },
      });
      pendingParks.push({ id, mesh: mesh ?? null });
    },
    onWreck() {
      const wasDriving = !!link.players.get(link.you)?.car || pendingDrives.length > 0;
      if (!wasDriving) return;
      link.event({ k: 'wreck' });
    },
    onEvent(by, e, key) {
      if (by !== link.you) return;
      if (e.k === 'drive') {
        const pending = pendingDrives.shift();
        if (key && pending) sharedKeys.set(pending.mesh, key);
      } else if (e.k === 'park') {
        const pending = pendingParks.shift();
        if (key && pending?.mesh) sharedKeys.set(pending.mesh, key);
      }
    },
    onDenied(id, why) {
      const driveIdx = pendingDrives.findIndex(p => p.id === id);
      if (driveIdx !== -1) {
        const [pending] = pendingDrives.splice(driveIdx, 1);
        notify(DENIAL_TEXT[why]);
        if (pending && s.drivenCar?.mesh === pending.mesh) pending.abort?.();
        return;
      }
      const parkIdx = pendingParks.findIndex(p => p.id === id);
      if (parkIdx !== -1) pendingParks.splice(parkIdx, 1);
    },
    reset() {
      pendingDrives.length = 0;
      pendingParks.length = 0;
    },
    dispose() {
      pendingDrives.length = 0;
      pendingParks.length = 0;
      for (const key of [...remoteFleetIds.keys()]) dropRemote(key);
      for (const key of [...hiddenBaseKeys]) releaseBase(key);
    },
  };
}
