// The drivable car: getting in and out, one driving step, and the hint that a car can be entered.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { boxDistance, boxFromPose, carHalfExtents } from '../drive/city-collision';
import { ENTER_DISTANCE_M, nearestEnterCandidate, type EnterCandidate } from '../drive/city-enter';
import { createDriftEffects } from '../drive/drift-effects';
import { createDriveMode, type DriveMode, type DriveMotion } from '../drive/drive';
import { frontWheelAngle } from '../drive/hero/hero-car';
import type { ImpactPose } from '../drive/impact-geometry';
import { findExitPlacement } from '../drive/onfoot';
import {
  HELI_ENTER_DISTANCE_M,
  HELI_HALF_LENGTH_M,
  HELI_HALF_WIDTH_M,
  HELI_RESPAWN_M,
  HELI_RUNTIME_ID,
} from '../drive/helicopter-site';
import { fallbackParkedPaint } from '../drive/parked-mask';
import { carModelForFleet } from '../traffic/car-catalog';
import { doorOf } from '../traffic/car-doors';
import { CAR_DIMENSIONS, type CarKind } from '../traffic/car-model';
import { createAftermath, playCarEntry } from './car-entry';
import { ensureCityGround } from './city-ground';
import { createCrashes, effectLight } from './crashes';
import { mountHud, unmountHud } from '../ui/hud-regions';
import { START_CAR_KEY, type DrivenCar, type Session } from './session';

/** Paint index of the red sedan the drive page starts in. */
const START_PAINT = 3;

/** Smoke puffs alive at once: every one covers a good part of a small screen. */
const PUFFS = { low: 10, medium: 24, high: 32 } as const;

/** Moves the drawn car to its pose. */
export function syncDrivenVisual(s: Session): void {
  if (!s.driveActive || !s.drive || !s.drivenCar || !s.fleet) return;
  const pose = s.drive.pose();
  const motion = s.drive.motion();
  s.fleet.setPose(s.drivenCar.mesh, pose.x, pose.y, pose.z, pose.yaw, frontWheelAngle(motion));
}

const STANDING: DriveMotion = { travel: 0, slipAngle: 0, slide: 0, steer: 0 };

/** Every frame, also on foot and knocked out: smoke fades and debris falls whatever happens. */
export function updateDriftEffects(s: Session, dt: number): void {
  if (!s.drive) return;
  const rolling = s.driveActive && !s.impacts.kind();
  const pose = s.drive.pose();
  s.drift?.update(dt, pose, rolling ? s.drive.motion() : STANDING);
  s.destruction?.update(dt, (!s.driveActive && s.walker?.get()) || pose, s.driveActive);
}

export function drivenPose(car: DriveMode): ImpactPose {
  const { x, y, z, yaw } = car.pose();
  return { x, y, z, yaw };
}

/** Real model dimensions of the driven car, the generic kind box without a licensed model. */
export function drivenSize(s: Session): { length: number; width: number; height: number } {
  const spec = s.carLibrary?.specs.find(known => known.id === s.drivenCar?.model);
  const { length, width, height } = spec ?? CAR_DIMENSIONS[s.drivenCar?.kind ?? 'sedan'];
  return { length, width, height };
}

/** One driving step; only this motion is swept for impacts, placements never are. */
export function stepDrivenCar(
  s: Session,
  car: DriveMode,
  dt: number,
  throttle: number,
  steer: number,
  boost: boolean,
  handbrake = false,
  nitro?: boolean,
): void {
  if (s.impacts.kind()) return;
  const before = drivenPose(car);
  car.update(dt, throttle, steer, boost, handbrake, nitro);
  if (s.driveActive) s.impacts.recordDrive(before, drivenPose(car), drivenSize(s), dt);
}

export interface Driving {
  /** G / «Сісти» / «Вийти»: enters the car nearby or leaves the driven one. */
  toggle(): void;
  /** Puts the player into a new car where the walker stands. */
  start(): Promise<void>;
  /** Refreshes which car can be entered and its on-screen hint. Call once per frame. */
  update(dt: number): void;
}

export interface DrivingOptions {
  openMap(): void;
  /** The key of the car the player sat down in; null after getting out. */
  onCar(key: string | null): void;
}

export function createDriving(s: Session, options: DrivingOptions): Driving {
  let busy = false;
  const aftermath = createAftermath();
  /** A car keeps its body through parking and driving off again, and its key with it. */
  const carKeys = new WeakMap<Mesh, string>();
  const hint = document.createElement('div');
  hint.id = 'bell-foot-hint';
  hint.className = 'bell-chip';
  hint.textContent = 'G — сісти';
  hint.style.display = 'none';
  mountHud(hint, 'bottom');
  s.onDispose(() => unmountHud(hint));

  const setCandidate = (candidate: EnterCandidate | null): void => {
    const heli = s.heliCandidate;
    s.enterCandidate = candidate;
    const near = candidate !== null || heli !== null;
    hint.textContent = heli && !candidate ? 'G — сісти в гелікоптер' : 'G — сісти';
    hint.style.display = near ? '' : 'none';
    s.touchControls.setCanEnter(near);
  };

  const ensureDrive = async (): Promise<DriveMode> => {
    if (s.drive) return s.drive;
    const { surface } = await ensureCityGround(s);
    // The city collision exists from here on; without it cars stay walls.
    const crashes = s.collision ? createCrashes(s) : null;
    s.destruction = crashes;
    s.onDispose(() => crashes?.dispose());
    const car = createDriveMode(
      s.scene,
      surface,
      s.collision ?? undefined,
      { onOpenMap: options.openMap },
      s.surfaceIndex,
      crashes ? { contacts: crashes.contacts } : {},
    );
    // Crossings may have loaded first; otherwise they attach themselves when they arrive.
    car.setObstacles(s.crossings?.obstacles ?? null);
    car.setNearProbe(s.nearProbe);
    s.drive = car;
    s.drift = createDriftEffects(s.scene, {
      audio: s.audio,
      roadAt: (x, z) => s.surfaceIndex.heightAt(x, z),
      puffs: PUFFS[s.quality.get()],
      light: effectLight(s),
    });
    s.onDispose(() => s.drift?.dispose());
    return car;
  };

  /** Everything that changes when the player sits down behind the wheel. */
  const board = (car: DriveMode, driven: DrivenCar, x: number, z: number, yaw: number): void => {
    s.drivenCar = driven;
    carKeys.set(driven.mesh, driven.key);
    car.place(x, z, yaw);
    car.setActive(true);
    s.fleet!.setPose(driven.mesh, x, car.pose().y, z, yaw);
    s.driveActive = true;
    s.destruction?.board(driven.mesh, drivenSize(s));
    s.walk = true;
    s.scene.activeCamera = s.playerCamera.camera;
    s.playerCamera.setBodyVisible(false);
    s.touchControls.setDriving(true);
    s.hud.setSpeed(0);
    s.pitch = s.input.getLook().pitch;
    s.input.setLook(yaw, s.pitch);
    setCandidate(null);
    options.onCar(driven.key);
  };

  /** Takes the candidate car out of its owner; null when it is gone or has no model. */
  const claim = (
    candidate: EnterCandidate,
  ): (DrivenCar & { x: number; z: number; yaw: number; y?: number; speed: number }) | null => {
    const { fleet, collision, parkedMask } = s;
    if (!fleet || !collision || !parkedMask) return null;
    if (candidate.source === 'runtime') {
      const car = fleet.remove(candidate.id);
      if (!car) return null;
      collision.removeRuntime(candidate.id);
      const { kind, paint, model, mesh, x, z, yaw } = car;
      const key = carKeys.get(mesh) ?? `parked-by-player:${car.id}`;
      return {
        kind,
        paint,
        ...(model ? { model } : {}),
        mesh,
        source: 'runtime',
        key,
        x,
        y: car.y,
        z,
        yaw,
        speed: 0,
      };
    }
    let kind: CarKind;
    let paint: number;
    let model: string | undefined;
    let key: string;
    let place: { x: number; z: number; yaw: number; y?: number; speed?: number };
    if (candidate.source === 'parked') {
      const info = candidate.info;
      kind = info.kind;
      // The licensed car keeps its colour; a baked box may be all there is before it loads.
      paint = s.parkedCars?.paintOf(candidate.index) ?? fallbackParkedPaint(info.x, info.z);
      model =
        s.parkedCars?.modelOf(candidate.index)?.id ??
        carModelForFleet(s.carLibrary?.specs ?? [], kind, paint)?.id;
      if (!model) return null;
      collision.takeParked(candidate.index);
      if (s.parkedCars) s.parkedCars.markTaken(candidate.index);
      else paint = parkedMask.hide(candidate.index, info).paint ?? paint;
      place = info;
      // Rows keep their places between visits, indexes only within one map version.
      key = `parked:${info.x.toFixed(0)},${info.z.toFixed(0)}`;
    } else {
      const peek = s.traffic?.snapshot().find(car => car.index === candidate.index);
      if (!peek?.model) return null;
      const info = s.traffic?.take(candidate.index);
      if (!info) return null;
      kind = info.kind;
      paint = info.paint;
      model = info.model || undefined;
      place = info;
      key = `traffic:${candidate.index}:${info.model}:${paint}`;
    }
    const mesh: Mesh = fleet.createMesh(kind, paint, model);
    return {
      kind,
      paint,
      ...(model ? { model } : {}),
      mesh,
      source: candidate.source,
      key,
      x: place.x,
      z: place.z,
      yaw: place.yaw,
      y: place.y,
      speed: place.speed ?? 0,
    };
  };

  const boardOnce = async (action: () => Promise<void>): Promise<void> => {
    if (busy || s.driveActive) return;
    busy = true;
    try {
      await action();
    } catch (error) {
      s.problem(`Машинка: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      busy = false;
    }
  };

  const boardHelicopter = (): void => {
    const helicopter = s.helicopter;
    if (!helicopter || s.heliActive) return;
    const pose = helicopter.pose();
    s.heliActive = true;
    helicopter.board();
    s.collision?.removeRuntime(HELI_RUNTIME_ID);
    s.walk = true;
    s.scene.activeCamera = s.playerCamera.camera;
    s.playerCamera.setBodyVisible(false);
    s.touchControls.setDriving(true);
    s.touchControls.setHelicopter(true);
    s.hud.setSpeed(0);
    s.input.setLook(pose.yaw, 0);
    s.pitch = 0;
    options.onCar(null);
    s.heliCandidate = null;
    setCandidate(null);
  };

  const leaveHelicopter = (): void => {
    const helicopter = s.helicopter;
    if (!helicopter || !s.heliActive || !s.walker || !s.collision) return;
    if (!helicopter.landed()) return;
    const pose = helicopter.pose();
    if (pose.on === 'roof' || pose.on === 'tree') {
      helicopter.notice('Тут вийти не можна — сядь на землю.');
      return;
    }
    const placement = findExitPlacement(
      s.collision,
      s.water,
      {
        x: pose.x,
        z: pose.z,
        yaw: pose.yaw,
        halfLength: HELI_HALF_LENGTH_M,
        halfWidth: HELI_HALF_WIDTH_M,
      },
      7,
    );
    if (!placement) return;
    stepOut(helicopter, pose, placement);
  };

  /** After a crash the helicopter is back on its pad and the player, unhurt, beside it. */
  const respawnBesidePad = (): void => {
    const helicopter = s.helicopter;
    if (!helicopter?.takeRespawn() || !s.heliActive || !s.walker || !s.collision) return;
    const pose = helicopter.pose();
    // A few steps to the left, looking at the helicopter: it is seen whole and ready again.
    const beside = {
      x: pose.x - Math.cos(pose.yaw) * HELI_RESPAWN_M,
      z: pose.z + Math.sin(pose.yaw) * HELI_RESPAWN_M,
      yaw: pose.yaw - Math.PI / 2,
    };
    stepOut(helicopter, pose, beside);
  };

  const stepOut = (
    helicopter: NonNullable<Session['helicopter']>,
    pose: { x: number; z: number; yaw: number },
    placement: { x: number; z: number; yaw: number },
  ): void => {
    if (!s.walker || !s.collision) return;
    s.heliActive = false;
    helicopter.leave();
    s.collision.addRuntime(
      HELI_RUNTIME_ID,
      boxFromPose(pose.x, pose.z, pose.yaw, HELI_HALF_LENGTH_M, HELI_HALF_WIDTH_M),
    );
    s.walker.place(placement.x, placement.z, placement.yaw);
    s.snapToWalker();
    s.playerCamera.setBodyVisible(true);
    s.touchControls.setHelicopter(false);
    s.touchControls.setDriving(false);
    s.hud.setSpeed(null);
    s.hud.setAltitude(null);
    s.pitch = s.input.getLook().pitch;
    s.input.setLook(placement.yaw, s.pitch);
    s.playerCamera.update(s.previous!, s.current!, 1, s.pitch, placement.yaw);
    update(0);
  };

  const enter = (candidate: EnterCandidate): Promise<void> =>
    boardOnce(async () => {
      const claimed = claim(candidate);
      if (!claimed) return;
      const { x, z, yaw, y, speed, ...driven } = claimed;
      const door = doorOf(driven.model ?? 'hero/sedan');
      if (!door) {
        board(await ensureDrive(), driven, x, z, yaw);
        return;
      }
      // Until somebody sits in it, it is a parked car like others: all others see it.
      const { kind, paint, model, mesh } = driven;
      const height = y ?? s.surfaceIndex.heightAt(x, z) ?? s.walker!.groundAt(x, z);
      const parked = { kind, paint, ...(model ? { model } : {}), mesh, x, y: height, z, yaw };
      const car = s.fleet!.park(parked);
      const { halfLength, halfWidth } = carHalfExtents(kind);
      s.collision!.addRuntime(car.id, boxFromPose(x, z, yaw, halfLength, halfWidth));
      carKeys.set(mesh, driven.key);
      const ready = ensureDrive();
      ready.catch(() => undefined);
      const driver = candidate.source === 'traffic' ? candidate.index : null;
      const seated = await playCarEntry(s, { car, door, driver, speed }, aftermath);
      const drive = await ready;
      if (!seated || !s.onFoot() || !s.fleet!.remove(car.id)) return;
      s.collision!.removeRuntime(car.id);
      board(drive, driven, car.x, car.z, car.yaw);
    });

  const start = (): Promise<void> =>
    boardOnce(async () => {
      const car = await ensureDrive();
      const at = s.walker!.get();
      const mesh = s.fleet!.createMesh('sedan', START_PAINT);
      board(
        car,
        { kind: 'sedan', paint: START_PAINT, mesh, source: 'free', key: START_CAR_KEY },
        at.x,
        at.z,
        at.yaw,
      );
    });

  /** Checks exit placement, parks the driven car where it stopped and puts the hero on foot. */
  const leave = (): void => {
    const { drive, fleet, collision, walker, drivenCar } = s;
    if (!drive || !fleet || !collision || !walker || !drivenCar) return;
    const { x, y, z, yaw } = drive.pose();
    const { halfLength, halfWidth } = carHalfExtents(drivenCar.kind);
    const placement = findExitPlacement(collision, s.water, { x, z, yaw, halfLength, halfWidth });
    if (!placement) return;
    s.driveActive = false;
    const { kind, paint, model, mesh } = drivenCar;
    const parked = fleet.park({ kind, paint, ...(model ? { model } : {}), mesh, x, y, z, yaw });
    // The car stays parked where it stopped and blocks walking and driving.
    collision.addRuntime(parked.id, boxFromPose(x, z, yaw, halfLength, halfWidth));
    s.drivenCar = null;
    options.onCar(null);
    drive.setActive(false);
    walker.place(placement.x, placement.z, placement.yaw);
    s.snapToWalker();
    s.playerCamera.setBodyVisible(true);
    s.touchControls.setDriving(false);
    s.hud.setSpeed(null);
    s.pitch = s.input.getLook().pitch;
    s.input.setLook(placement.yaw, s.pitch);
    s.playerCamera.update(s.previous!, s.current!, 1, s.pitch, placement.yaw);
    update(0);
  };

  const update = (dt: number): void => {
    const { collision, fleet } = s;
    aftermath.step(dt);
    respawnBesidePad();
    if (s.stage || s.impacts.kind() || !s.onFoot() || !collision || !fleet) {
      s.heliCandidate = null;
      setCandidate(null);
      return;
    }
    const { x, z } = s.walker!.get();
    let candidate = nearestEnterCandidate({
      collision,
      fleet,
      traffic: s.traffic,
      x,
      z,
      maxDist: ENTER_DISTANCE_M,
    });
    let heli: Session['heliCandidate'] = null;
    const helicopter = s.helicopter;
    if (helicopter && helicopter.landed()) {
      const pose = helicopter.pose();
      const dist = boxDistance(
        boxFromPose(pose.x, pose.z, pose.yaw, HELI_HALF_LENGTH_M, HELI_HALF_WIDTH_M),
        x,
        z,
      );
      if (dist <= HELI_ENTER_DISTANCE_M) {
        heli = { dist, x: pose.x, z: pose.z, yaw: pose.yaw };
        if (candidate && candidate.dist <= dist) heli = null;
        else candidate = null;
      }
    }
    s.heliCandidate = heli;
    setCandidate(candidate);
  };

  return {
    toggle() {
      if (s.impacts.kind()) return;
      if (s.stage) s.stage.skip();
      else if (s.driveActive) leave();
      else if (s.heliActive) leaveHelicopter();
      else if (s.onFoot() && s.heliCandidate) boardHelicopter();
      else if (s.onFoot() && s.enterCandidate) void enter(s.enterCandidate);
      // The start car failed to load: G tries again.
      else if (!s.drive && s.walker && s.params.startInCar) void start();
    },
    start,
    update,
  };
}
