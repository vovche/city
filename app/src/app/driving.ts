// The drivable car: getting in and out, one driving step, and the hint that a car can be entered.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { boxFromPose, carHalfExtents } from '../drive/city-collision';
import { ENTER_DISTANCE_M, nearestEnterCandidate, type EnterCandidate } from '../drive/city-enter';
import { createDriftEffects } from '../drive/drift-effects';
import type { DriveHudOptions } from '../drive/drive-hud';
import { createDriveMode, type DriveMode, type DriveMotion } from '../drive/drive';
import { frontWheelAngle } from '../drive/hero/hero-car';
import type { ImpactPose } from '../drive/impact-geometry';
import { findExitPlacement } from '../drive/onfoot';
import { parkedKey } from '../friends/car-key';
import { CYBERTRUCK_SIZE } from '../drive/hero/cybertruck-geometry';
import { handlingOf, isElectric } from '../drive/handling';
import { realCarOf, type RealCar } from '../drive/realistic';
import { createMotorSound, playBump } from '../audio/street';
import { playEvHum } from '../audio/ev-hum';
import { CYBERTRUCK_MODEL, floats } from '../drive/water-rules';
import { raisedCrossings } from './road-rules';
import { createBoating } from './boating';
import { createCybertruck } from './cybertruck';
import { createCybertruckHint } from './cybertruck-hint';
import { createSinking } from './sinking';
import { fallbackParkedPaint } from '../drive/parked-mask';
import { isOffroadModel } from '../drive/traction';
import { carModelForFleet, HERO_CAR_MODEL } from '../traffic/car-catalog';
import { doorOf } from '../traffic/car-doors';
import { carDimensions, type CarKind } from '../traffic/car-model';
import { exitScene } from './car-exit';
import { createAftermath, playCarEntry } from './car-entry';
import { ensureCityGround, loadCars } from './city-ground';
import type { Destruction } from '../destruction/destruction';
import { createCrashes, effectLight } from './crashes';
import { mountHud, unmountHud } from '../ui/hud-regions';
import { START_CAR_KEY, type DrivenCar, type Session } from './session';
import { createHeliBoarding } from './heli-boarding';
import { createLadderClimb } from './ladder-climb';
import { createRides } from './rides';
import { createBuses } from './buses';
import { createSchoolTest } from './school-test';
import { createVending } from './vending';
import { createGliderPlay } from './glider-play';
import { createVitals } from './vitals';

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
  s.drivenCar.mesh.rotation.x = -(motion.roadPitch ?? 0);
}

const STANDING: DriveMotion = { travel: 0, slipAngle: 0, slide: 0, steer: 0 };

/** What cars break, which is also where the fences that stop walkers come from. */
function ensureCrashes(s: Session): Destruction | null {
  if (s.destruction || !s.collision) return s.destruction ?? null;
  const crashes = createCrashes(s);
  s.destruction = crashes;
  s.onDispose(() => crashes.dispose());
  return crashes;
}

/** Every frame, also on foot and knocked out: smoke fades and debris falls whatever happens. */
export function updateDriftEffects(s: Session, dt: number): void {
  // The town is complete once it has people: from then on its fences stand in the way.
  if (s.pedestrians) ensureCrashes(s);
  if (s.drive) {
    const rolling = s.driveActive && !s.impacts.kind();
    s.drift?.update(dt, s.drive.pose(), rolling ? s.drive.motion() : STANDING);
  }
  const at = (!s.driveActive && s.walker?.get()) || s.drive?.pose();
  if (at) s.destruction?.update(dt, at, s.driveActive);
}

export function drivenPose(car: DriveMode): ImpactPose {
  const { x, y, z, yaw } = car.pose();
  return { x, y, z, yaw };
}

/** Real model dimensions of the driven car, the generic kind box without a licensed model. */
export function drivenSize(s: Session): { length: number; width: number; height: number } {
  const spec = s.carLibrary?.specs.find(known => known.id === s.drivenCar?.model);
  const { length, width, height } = spec ?? carDimensions(s.drivenCar?.kind ?? 'sedan');
  if (s.drivenCar?.model === CYBERTRUCK_MODEL) return { ...CYBERTRUCK_SIZE };
  return { length, width, height };
}

/** The mass the crash physics was last told, per car mode. */
const applied = new WeakMap<DriveMode, { mesh: Mesh; real: RealCar | null }>();

/** The setting «Фізика водіння» switches the driven car over at once. */
function applyPhysics(s: Session, car: DriveMode): void {
  const driven = s.drivenCar;
  if (!driven) return;
  const real = s.physics === 'real' ? realCarOf(driven.model, driven.kind) : null;
  const last = applied.get(car);
  if (last && last.mesh === driven.mesh && last.real === real) return;
  if (last) {
    last.mesh = driven.mesh;
    last.real = real;
  } else applied.set(car, { mesh: driven.mesh, real });
  car.setReal(real);
  s.destruction?.weigh(real?.mass ?? null);
}

const motors = new WeakMap<DriveMode, ReturnType<typeof createMotorSound>>();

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
  applyPhysics(s, car);
  const before = drivenPose(car);
  car.update(dt, throttle, steer, boost, handbrake, nitro);
  if (s.driveActive && s.drivenCar && dt > 0) {
    const { model, kind } = s.drivenCar;
    const { speed } = car.pose();
    const electric = isElectric(model);
    if (electric) playEvHum(s.audio, dt, speed, model);
    let sound = motors.get(car);
    if (!sound) motors.set(car, (sound = createMotorSound(s.audio)));
    sound(dt, speed, throttle, realCarOf(model, kind).mass, electric, model);
  }
  if (s.driveActive) s.impacts.recordDrive(before, drivenPose(car), drivenSize(s), dt);
}

export interface Driving {
  /** G / «Сісти» / «Вийти»: enters the car nearby or leaves the driven one. */
  toggle(): void;
  /** Out of the car wherever it stands, for the police. */
  eject(): void;
  /** Puts the player into a new car where the walker stands. */
  start(): Promise<void>;
  /** The river takes the driven car: gone for good, the player on foot where it was. */
  wreck(): void;
  /** Refreshes which car can be entered and its on-screen hint. Call once per frame. */
  update(dt: number): void;
}

export interface DrivingOptions {
  hud: DriveHudOptions;
  /** The key of the car the player sat down in; null after getting out. */
  onCar(key: string | null): void;
}

export function createDriving(s: Session, options: DrivingOptions): Driving {
  let busy = false;
  const aftermath = createAftermath();
  const vitals = createVitals(s);
  s.vitals = vitals;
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

  const heliBoarding = createHeliBoarding(s, {
    onBoard: () => {
      if (s.driveActive && s.drive) {
        const { x, y, z, yaw } = s.drive.pose();
        s.friends?.cars?.onPark({ x, y, z, yaw });
      }
      options.onCar(null);
      s.heliCandidate = null;
      setCandidate(null);
    },
    onStepOut: () => update(0),
  });

  const ladderClimb = createLadderClimb(s);
  const gliderPlay = createGliderPlay(s);
  const rides = createRides(s);
  s.rides = rides;
  const buses = createBuses(s);
  s.buses = buses;
  const vending = createVending(s);
  const schoolTest = createSchoolTest(s);

  const ensureDrive = async (): Promise<DriveMode> => {
    if (s.drive) return s.drive;
    const { surface } = await ensureCityGround(s);
    // The city collision exists from here on; without it cars stay walls.
    const crashes = ensureCrashes(s);
    const car = createDriveMode(
      s.scene,
      surface,
      s.collision ?? undefined,
      options.hud,
      s.surfaceIndex,
      {
        ...(crashes ? { contacts: crashes.contacts } : {}),
        tables: raisedCrossings(s),
        onBump: speed => playBump(s.audio, speed),
        onStuck(what, x, z) {
          if (what !== 'tow') return s.stats?.stuck(x, z, what);
          s.stats?.deed('tow');
          s.stats?.rescued(x, z);
        },
      },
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

  const abortDrive = (driven: DrivenCar): void => {
    if (!s.driveActive || s.drivenCar !== driven) return;
    const { drive, collision, walker } = s;
    s.driveActive = false;
    s.drivenCar = null;
    driven.mesh.dispose();
    options.onCar(null);
    if (drive) {
      const { x, y, z, yaw } = drive.pose();
      drive.setActive(false);
      if (walker && collision) {
        const { halfLength, halfWidth } = carHalfExtents(driven.kind, driven.model);
        const placement = findExitPlacement(collision, s.water, {
          x,
          y,
          z,
          yaw,
          halfLength,
          halfWidth,
        }) ?? { x, z, yaw };
        walker.place(placement.x, placement.z, placement.yaw);
        s.snapToWalker();
        s.pitch = s.input.getLook().pitch;
        s.input.setLook(placement.yaw, s.pitch);
      }
    }
    s.playerCamera.setBodyVisible(true);
    s.touchControls.setDriving(false);
    s.hud.setSpeed(null);
    update(0);
  };

  /** Everything that changes when the player sits down behind the wheel. */
  const cybertruckHint = createCybertruckHint();
  const board = (car: DriveMode, driven: DrivenCar, x: number, z: number, yaw: number): void => {
    s.drivenCar = driven;
    if (driven.model === CYBERTRUCK_MODEL) cybertruckHint();
    carKeys.set(driven.mesh, driven.key);
    car.setOffroad(isOffroadModel(driven.model));
    car.setHandling(handlingOf(driven.model));
    car.setFloat(floats(driven.model) ? (wx, wz) => s.water?.surfaceAt(wx, wz) ?? null : null);
    car.place(x, z, yaw);
    car.setActive(true);
    s.fleet!.setPose(driven.mesh, x, car.pose().y, z, yaw);
    s.driveActive = true;
    s.destruction?.board(driven.mesh, drivenSize(s));
    // The new body starts with the mass of its footprint.
    applied.delete(car);
    applyPhysics(s, car);
    s.walk = true;
    s.scene.activeCamera = s.playerCamera.camera;
    s.playerCamera.setBodyVisible(false);
    s.touchControls.setDriving(true);
    s.hud.setSpeed(0);
    s.pitch = s.input.getLook().pitch;
    s.input.setLook(yaw, s.pitch);
    setCandidate(null);
    options.onCar(driven.key);
    s.friends?.cars?.onDrive(driven, driven.source, () => abortDrive(driven));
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

  const enter = (candidate: EnterCandidate): Promise<void> =>
    boardOnce(async () => {
      if (s.friends?.cars) {
        const fc =
          candidate.source === 'runtime' ? s.fleet?.list().find(c => c.id === candidate.id) : null;
        const localKey =
          candidate.source === 'parked'
            ? parkedKey(candidate.info.x, candidate.info.z)
            : fc
              ? (carKeys.get(fc.mesh) ?? '')
              : '';
        if (!s.friends.cars.canClaim(candidate.source, localKey, fc?.mesh)) return;
      }
      const claimed = claim(candidate);
      if (!claimed) return;
      if (claimed.source === 'traffic') s.law?.offence('stealDriven');
      else if (claimed.source === 'parked') s.law?.offence('takeParked');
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
      const { halfLength, halfWidth } = carHalfExtents(kind, model);
      s.collision!.addRuntime(car.id, boxFromPose(x, z, yaw, halfLength, halfWidth));
      carKeys.set(mesh, driven.key);
      const ready = ensureDrive();
      ready.catch(() => undefined);
      const driver = candidate.source === 'traffic' ? candidate.index : null;
      s.friends?.cars?.setEnteringMesh(mesh);
      let seated = false;
      try {
        seated = await playCarEntry(s, { car, door, driver, speed }, aftermath);
      } finally {
        s.friends?.cars?.setEnteringMesh(null);
      }
      const drive = await ready;
      if (s.friends?.cars && !s.friends.cars.canClaim(candidate.source, driven.key, driven.mesh)) {
        if (s.fleet!.remove(car.id)) {
          s.collision!.removeRuntime(car.id);
          car.mesh.dispose();
        }
        return;
      }
      if (!seated || !s.onFoot() || !s.fleet!.remove(car.id)) return;
      s.collision!.removeRuntime(car.id);
      board(drive, driven, car.x, car.z, car.yaw);
    });

  const start = (): Promise<void> =>
    boardOnce(async () => {
      const car = await ensureDrive();
      // The player's own car; without the car files the game's plain sedan stands in.
      const library = await loadCars(s).catch(() => null);
      const model = library?.spec(HERO_CAR_MODEL) ? HERO_CAR_MODEL : undefined;
      // No car appears on a roof.
      if (s.law?.detained() || s.walker?.aloft()) return;
      const at = s.walker!.get();
      const mesh = s.fleet!.createMesh('sedan', START_PAINT, model);
      board(
        car,
        {
          kind: 'sedan',
          paint: START_PAINT,
          ...(model ? { model } : {}),
          mesh,
          source: 'free',
          key: START_CAR_KEY,
        },
        at.x,
        at.z,
        at.yaw,
      );
    });

  /** Checks exit placement, parks the driven car where it stopped and puts the hero on foot. */
  const leave = (forced = false): void => {
    const { drive, fleet, collision, walker, drivenCar } = s;
    if (!drive || !fleet || !collision || !walker || !drivenCar) return;
    const { x, y, z, yaw } = drive.pose();
    const { halfLength, halfWidth } = carHalfExtents(drivenCar.kind, drivenCar.model);
    const door = doorOf(drivenCar.model ?? 'hero/sedan');
    const exit = !forced && door ? exitScene(s, door, { x, z, yaw }) : null;
    const found = findExitPlacement(collision, s.water, {
      x,
      y,
      z,
      yaw,
      halfLength,
      halfWidth,
      preferredExit: exit?.spot,
    });
    const placement = found ?? (forced ? { x, z, yaw } : null);
    if (!placement) return;
    s.driveActive = false;
    const { kind, paint, model, mesh } = drivenCar;
    const parked = fleet.park({ kind, paint, ...(model ? { model } : {}), mesh, x, y, z, yaw });
    // The car stays parked where it stopped and blocks walking and driving.
    collision.addRuntime(parked.id, boxFromPose(x, z, yaw, halfLength, halfWidth));
    s.drivenCar = null;
    options.onCar(null);
    s.friends?.cars?.onPark({ x, y, z, yaw }, mesh);
    drive.setActive(false);
    walker.place(placement.x, placement.z, placement.yaw);
    s.snapToWalker();
    s.playerCamera.setBodyVisible(true);
    if (exit && Math.hypot(placement.x - exit.landing.x, placement.z - exit.landing.z) < 0.01)
      exit.play(parked);
    s.touchControls.setDriving(false);
    s.hud.setSpeed(null);
    s.pitch = s.input.getLook().pitch;
    s.input.setLook(placement.yaw, s.pitch);
    s.playerCamera.update(s.previous!, s.current!, 1, s.pitch, placement.yaw);
    update(0);
  };

  const wreck = (): void => {
    const { drive, walker, drivenCar } = s;
    if (!drive || !walker || !drivenCar) return;
    const { x, z, yaw } = drive.pose();
    s.driveActive = false;
    s.drivenCar = null;
    drivenCar.mesh.dispose();
    options.onCar(null);
    s.friends?.cars?.onWreck();
    drive.setActive(false);
    walker.place(x, z, yaw);
    s.snapToWalker();
    s.touchControls.setDriving(false);
    s.hud.setSpeed(null);
  };
  const sinking = createSinking(s, wreck);
  s.sinking = sinking;
  const parkCybertruck = createCybertruck(s);
  const boating = createBoating(s);
  s.boating = boating;

  const update = (dt: number): void => {
    const { collision, fleet } = s;
    aftermath.step(dt);
    heliBoarding.frame();
    gliderPlay.frame(dt);
    vitals.update(dt);
    sinking.effects(dt);
    parkCybertruck();
    boating.frame();
    ladderClimb.animate();
    rides.frame();
    buses.frame();
    vending.frame();
    s.holiday?.frame();
    if (s.stage || s.impacts.kind() || !s.onFoot() || !collision || !fleet) {
      s.heliCandidate = null;
      setCandidate(null);
      if (boating.aboard()) s.touchControls.setCanEnter(true);
      if (s.cinema && s.site === s.cinema) s.touchControls.setCanEnter(s.cinema.canAct());
      schoolTest.prompt(hint);
      return;
    }
    if (s.walker!.riding()) {
      s.heliCandidate = null;
      setCandidate(null);
      if (rides.riding()) rides.prompt(hint);
      else if (buses.aboard()) buses.prompt(hint);
      else if (s.friends?.passenger?.riding()) s.friends.passenger.prompt(hint);
      else gliderPlay.prompt(hint);
      return;
    }
    if (s.walker!.climbing()) {
      s.heliCandidate = null;
      setCandidate(null);
      ladderClimb.frame(hint);
      return;
    }
    const { x, y, z } = s.walker!.get();
    // No car is within reach from a roof.
    const candidate = s.walker!.aloft()
      ? null
      : nearestEnterCandidate({
          collision,
          fleet,
          traffic: s.traffic,
          x,
          z,
          maxDist: ENTER_DISTANCE_M,
        });
    const friendCar =
      !s.walker!.aloft() && s.friends?.passenger ? s.friends.passenger.near() : null;
    const preferFriend = friendCar !== null && (!candidate || friendCar.dist <= candidate.dist);
    const carDist = preferFriend ? friendCar!.dist : candidate?.dist;
    const near = heliBoarding.near(x, y, z);
    s.heliCandidate = near && !(carDist !== undefined && carDist <= near.dist) ? near : null;
    setCandidate(s.heliCandidate || preferFriend ? null : candidate);
    if (!s.heliCandidate && preferFriend) s.friends!.passenger!.prompt(hint, friendCar!);
    // A ladder within reach goes before a car beside it, not before the helicopter.
    ladderClimb.frame(s.heliCandidate ? null : hint);
    if (!s.heliCandidate) gliderPlay.prompt(hint);
    const bike = rides.reach();
    if (!s.heliCandidate && bike !== null && !(carDist !== undefined && carDist < bike))
      rides.prompt(hint);
    if (!s.heliCandidate && !(carDist !== undefined && carDist < 1.5)) vending.prompt(hint);
    if (!s.heliCandidate && !(carDist !== undefined && carDist < 1.5)) s.holiday?.prompt(hint);
    if (!s.heliCandidate && !(carDist !== undefined && carDist < 1.5)) buses.prompt(hint);
    if (!candidate && !friendCar && !near && !s.walker!.aloft() && boating.near(x, z))
      s.touchControls.setCanEnter(true);
  };

  return {
    wreck,
    eject() {
      if (s.driveActive && !sinking.active()) leave(true);
    },
    toggle() {
      if (s.impacts.kind() || s.law?.detained() || sinking.active()) return;
      if (s.stage) s.stage.skip();
      else if (schoolTest.toggle()) return;
      else if (s.cinema && s.site === s.cinema) s.cinema.action();
      else if (boating.aboard()) boating.leave();
      else if (rides.riding()) rides.leave();
      else if (s.friends?.passenger?.riding()) s.friends.passenger.leave();
      else if (!s.driveActive && !s.heliActive && buses.toggle()) return;
      else if (s.driveActive) leave();
      else if (s.heliActive) heliBoarding.leave();
      else {
        const friendCar =
          s.onFoot() && !s.walker?.aloft() ? (s.friends?.passenger?.near() ?? null) : null;
        const preferFriend =
          friendCar !== null && (!s.enterCandidate || friendCar.dist <= s.enterCandidate.dist);
        const nearCarDist = preferFriend ? friendCar!.dist : s.enterCandidate?.dist;
        if (s.onFoot() && s.heliCandidate) heliBoarding.board();
        else if (s.onFoot() && gliderPlay.toggle()) return;
        else if (s.onFoot() && ladderClimb.toggle()) return;
        else if (!(nearCarDist !== undefined && nearCarDist < 1.5) && vending.toggle()) return;
        else if (!(nearCarDist !== undefined && nearCarDist < 1.5) && s.holiday?.toggle()) return;
        else if (
          s.onFoot() &&
          rides.reach() !== null &&
          !(nearCarDist !== undefined && nearCarDist < rides.reach()!)
        )
          rides.mount();
        else if (s.onFoot() && preferFriend) s.friends!.passenger!.board(friendCar!);
        else if (s.onFoot() && s.enterCandidate) void enter(s.enterCandidate);
        else if (s.onFoot() && !s.walker!.aloft() && boating.near(s.current!.x, s.current!.z))
          boating.board();
        // The start car failed to load: G tries again.
        else if (!s.drive && s.walker && s.params.startInCar) void start();
      }
    },
    start,
    update,
  };
}
