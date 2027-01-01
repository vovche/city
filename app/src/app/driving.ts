import { busKind } from '../bus/fleet';
import { vehicleHint } from '../ui/vehicle-hint';
import { placeBoardedBus } from '../render/boarded-bus';
import { streamSurvey } from './survey-stream';
// The drivable car: getting in and out, one driving step, and the hint that a car can be entered.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { boxFromPose, carHalfExtents } from '../drive/city-collision';
import type { EnterCandidate } from '../drive/city-enter';
import { createDriftEffects } from '../drive/drift-effects';
import { createDriveMode, type DriveMode, type DriveMotion } from '../drive/drive';
import { createCockpit } from '../drive/cockpit';
import { OVERHEAD_M } from '../traffic/bridge-height';
import { carRenderer } from '../traffic/car-renderer';
import { frontWheelAngle } from '../drive/hero/hero-car';
import type { ImpactPose } from '../drive/impact-geometry';
import { findExitPlacement } from '../drive/onfoot';
import { createRoomCarContacts } from '../friends/road-cars';
import { resolveCar } from '../friends/cars';
import type { Car, Spot } from '../net/protocol';
import { playsRough } from '../render/avatars/player-wardrobe';
import { parkedKey } from '../friends/car-key';
import { HERO_SPECS } from '../drive/hero/hero-spec';
import { CYBERTRUCK_SIZE, CYBERTRUCK_REAR_TYRE } from '../drive/hero/cybertruck-geometry';
import { handlingOf, isElectric } from '../drive/handling';
import { realCarOf, type RealCar } from '../drive/realistic';
import { createMotorSound, playBump } from '../audio/street';
import { CYBERTRUCK_MODEL, floats } from '../drive/water-rules';
import { raisedCrossings, roadHoles } from './road-rules';
import { createBoating } from './boating';
import { createCybertruck } from './cybertruck';
import { createCybertruckHint } from './cybertruck-hint';
import { cityCameraPath } from './camera-path';
import { createSinking } from './sinking';
import { fallbackParkedPaint } from '../drive/parked-mask';
import { isOffroadModel } from '../drive/traction';
import { carModelForFleet } from '../traffic/car-catalog';
import { doorOf } from '../traffic/car-doors';
import { bodyWidth, carDimensions, type CarKind } from '../traffic/car-model';
import { exitScene } from './car-exit';
import { createAftermath, playCarEntry } from './car-entry';
import { ensureCityGround, loadCars } from './city-ground';
import type { Destruction } from '../destruction/destruction';
import { createCrashes, effectLight } from './crashes';
import { mountHud, unmountHud } from '../ui/hud-regions';
import { carAtStart, restoreParkingSpace } from './car-start';
import type { DrivenCar, Session } from './session';
import { createHeliBoarding } from './heli-boarding';
import { createClimbHint } from './climb-hint';
import { createLadderClimb } from './ladder-climb';
import { createRides } from './rides';
import { createBuses, type BusTarget } from './buses';
import { createCarPassenger } from './car-passenger';
import type { FleetCar } from '../drive/car-fleet';
import { busAxles, halfTrack, BUS_TYRE_WIDTH_M } from '../bus/ground';
import { routeBusKind, routeBusModel, SHAPES } from '../bus/seats';
import { attemptPatrol } from './patrol-entry';
import { roadBoardingTarget } from './road-boarding-target';
import { createPumps } from './pumps';
import { createSchoolTest } from './school-test';
import { createVending } from './vending';
import { createCastleGate } from './castle-gate';
import { createStreetGirls } from './street-girls';
import { createBungeePlay } from './bungee-play';
import { createGliderPlay } from './glider-play';
import { createRoof } from './roof';
import { createSuspension } from './suspension';
import { createVitals } from './vitals';

/** Smoke puffs alive at once: every one covers a good part of a small screen. */
const PUFFS = { low: 10, medium: 24, high: 32 } as const;

/** Moves the drawn car to its pose. */
export function syncDrivenVisual(s: Session): void {
  if (!s.driveActive || !s.drive || !s.drivenCar || !s.fleet) return;
  const pose = s.drive.pose();
  const motion = s.drive.motion();
  const steer = frontWheelAngle(motion);
  if (
    routeBusKind(s.drivenCar.model) &&
    placeBoardedBus(s.drivenCar.mesh, pose.x, pose.y, pose.z, pose.yaw, steer, motion)
  )
    return;
  s.fleet.setPose(s.drivenCar.mesh, pose.x, pose.y, pose.z, pose.yaw, steer);
  s.drivenCar.mesh.rotation.x = -(motion.roadPitch ?? 0);
  s.drivenCar.mesh.rotation.z = motion.roadRoll ?? 0;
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
    const rolling = s.driveActive && !s.impacts.kind() && !s.sinking?.active();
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
  const model = s.drivenCar?.model;
  if (model === CYBERTRUCK_MODEL) return { ...CYBERTRUCK_SIZE };
  const spec = model ? s.carLibrary?.spec(model) : null;
  const { length, width, height } = spec ?? carDimensions(s.drivenCar?.kind ?? 'sedan', model);
  return { length, width: spec ? bodyWidth(spec) : width, height };
}

/** Shared with replays so skids follow the same physical wheels there. */
export function rearTyre(s: Session, kind: DrivenCar['kind'], model?: string) {
  if (model === CYBERTRUCK_MODEL) return CYBERTRUCK_REAR_TYRE;
  const bus = routeBusKind(model);
  if (bus) {
    const { length, width } = SHAPES[bus];
    return { x: halfTrack(width), z: busAxles(length)[1], width: BUS_TYRE_WIDTH_M };
  }
  const rear = model && s.carLibrary?.spec(model)?.wheels?.rear;
  const fallback = HERO_SPECS[kind];
  return rear || { x: fallback.trackHalf, z: fallback.archZ[1], width: fallback.tyreWidth };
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
  streamSurvey(s, before.x, before.z);
  car.update(dt, throttle, steer, boost, handbrake, nitro);
  if (s.driveActive && s.drivenCar && dt > 0) {
    const { model, kind } = s.drivenCar;
    const { speed } = car.pose();
    const electric = isElectric(model);
    let sound = motors.get(car);
    if (!sound) motors.set(car, (sound = createMotorSound(s.audio)));
    sound(dt, speed, throttle, realCarOf(model, kind).mass, electric, model);
  }
  if (s.driveActive) s.impacts.recordDrive(before, drivenPose(car), drivenSize(s), dt);
}

export interface Driving {
  /** G / «Сісти» / «Вийти»: enters the car nearby or leaves the driven one. */
  toggle(): void;
  /** B / «Дах»: opens or closes the roof of a convertible. */
  toggleRoof(): void;
  /** Out of the car wherever it stands, for the police. */
  eject(): void;
  loseSharedCar(key: string): void;
  takeSharedCar(wire: Car, spot: Spot, key: string): Promise<boolean>;
  /** Puts the player into a new car where the walker stands. */
  start(): Promise<void>;
  /** The river takes the driven car: gone for good, the player on foot where it was. */
  wreck(): void;
  /** Refreshes which car can be entered and its on-screen hint. Call once per frame. */
  update(dt: number): void;
}

export interface DrivingOptions {
  /** The key of the car the player sat down in; null after getting out. */
  onCar(key: string | null): void;
  storage: Storage | null;
}

export function createDriving(s: Session, options: DrivingOptions): Driving {
  let busy = false;
  const aftermath = createAftermath();
  const vitals = createVitals(s);
  s.vitals = vitals;
  const suspension = createSuspension(s, options.storage);
  s.suspension = suspension;
  const roof = createRoof(s);
  /** A car keeps its body through parking and driving off again, and its key with it. */
  const carKeys = new WeakMap<Mesh, string>();
  let ownParked: FleetCar | null = null;
  const hint = document.createElement('div');
  hint.id = 'bell-foot-hint';
  hint.className = 'bell-chip';
  hint.textContent = 'G — сісти';
  hint.style.display = 'none';
  mountHud(hint, 'bottom');
  s.onDispose(() => unmountHud(hint));

  const clearCandidate = (): void => {
    s.enterCandidate = null;
    hint.classList.remove('bell-chip--ladder');
    vehicleHint(hint, s.touchControls, null);
  };

  const heliBoarding = createHeliBoarding(s, {
    onBoard: () => {
      if (s.driveActive && s.drive) {
        const { x, y, z, yaw } = s.drive.pose();
        s.friends?.cars?.onPark({ x, y, z, yaw });
      }
      options.onCar(null);
      s.heliCandidate = null;
      clearCandidate();
    },
    onStepOut: () => update(0),
  });

  const ladderClimb = createLadderClimb(s);
  const climbHint = createClimbHint(s);
  const gliderPlay = createGliderPlay(s);
  s.glider = gliderPlay;
  const bungee = createBungeePlay(s);
  s.bungee = bungee;
  const rides = createRides(s);
  s.rides = rides;
  const buses = createBuses(s);
  s.buses = buses;
  const passenger = createCarPassenger(s);
  s.localCarPassenger = passenger.riding;
  s.localPassengerModel = passenger.model;
  const vending = createVending(s);
  const castleGate = createCastleGate(s, options.storage);
  s.castleGate = castleGate;
  const streetGirls = createStreetGirls(s);
  const pumps = createPumps(s);
  s.pumps = pumps;
  const schoolTest = createSchoolTest(s);

  const ensureDrive = async (): Promise<DriveMode> => {
    if (s.drive) return s.drive;
    const { surface } = await ensureCityGround(s);
    // The city collision exists from here on; without it cars stay walls.
    const crashes = ensureCrashes(s);
    const roomContact = s.friends ? createRoomCarContacts() : null;
    const car = createDriveMode(
      s.scene,
      surface,
      s.collision ?? undefined,
      undefined,
      {
        heightAt: (x, z, limit) =>
          s.surfaceIndex.heightAt(x, z, limit) ?? s.survey?.heightAt(x, z) ?? null,
        kindAt: s.surfaceIndex.kindAt,
      },
      {
        minimap: false,
        ...(crashes ? { contacts: crashes.contacts } : {}),
        canMove: (x, z, yaw) => s.survey?.canMove(x, z, yaw) ?? true,
        cameraGround: (x, z) => s.survey?.heightAt(x, z) ?? null,
        ...(roomContact && {
          roomContact(at, state, dt) {
            const others = s.friends?.roadCars();
            if (!others?.length) return;
            const { height, width, length } = drivenSize(s);
            roomContact(at, height, width, length, state, dt, others);
          },
        }),
        tables: raisedCrossings(s),
        holes: roadHoles(s),
        cameraPath: cityCameraPath(s),
        onBump(speed) {
          playBump(s.audio, speed);
          suspension.knock(speed);
        },
        onHole(blow) {
          suspension.wear(blow);
          s.orders?.shake('hole', blow);
        },
        onCrash(mps) {
          s.orders?.shake('crash', mps);
          s.exam?.crash(mps);
        },
        onStuck(what, x, z) {
          if (what !== 'tow') return s.stats?.stuck(x, z, what);
          s.stats?.deed('tow');
          s.stats?.rescued(x, z);
        },
      },
    );
    // Crossings may have loaded first; otherwise they attach themselves when they arrive.
    car.setObstacles(s.roadObstacles());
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
        walker.place(placement.x, placement.z, placement.yaw, y);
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
  const board = (
    car: DriveMode,
    driven: DrivenCar,
    x: number,
    z: number,
    yaw: number,
    announce = true,
  ): void => {
    s.drivenCar = driven;
    if (driven.model === CYBERTRUCK_MODEL) cybertruckHint();
    carKeys.set(driven.mesh, driven.key);
    car.setOffroad(isOffroadModel(driven.model));
    car.setHandling(handlingOf(driven.model));
    const size = drivenSize(s);
    // Only the microcar may try a pedestrian bridge. Count mirrors at its gates.
    const bridgeWidth =
      driven.model === 'microlino'
        ? (s.carLibrary?.spec(driven.model)?.width ?? size.width)
        : undefined;
    car.setBody(size.length, size.width, bridgeWidth);
    car.setFloat(floats(driven.model) ? (wx, wz) => s.water?.surfaceAt(wx, wz) ?? null : null);
    car.place(x, z, yaw, s.current?.y);
    car.setActive(true);
    s.fleet!.setPose(driven.mesh, x, car.pose().y, z, yaw);
    s.driveActive = true;
    const body = carRenderer(s.scene).bodyOf?.(driven.mesh);
    car.chase.fit(
      size,
      createCockpit(driven.mesh, driven.model, body),
      s.touchControls.drivingInset,
    );
    s.drift?.fit(rearTyre(s, driven.kind, driven.model));
    s.destruction?.board(driven.mesh, size);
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
    clearCandidate();
    options.onCar(driven.key);
    if (announce) s.friends?.cars?.onDrive(driven, driven.source, () => abortDrive(driven));
  };

  /** Takes the candidate car out of its owner; null when it is gone or has no model. */
  const claim = (
    candidate: EnterCandidate,
  ):
    | (DrivenCar & {
        npc?: import('../traffic/npc-trip').TownNpc | undefined;
        x: number;
        z: number;
        yaw: number;
        y?: number;
        speed: number;
      })
    | null => {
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
    let npc: import('../traffic/npc-trip').TownNpc | undefined;
    let place: { x: number; z: number; yaw: number; y?: number; speed?: number };
    if (candidate.source === 'parked') {
      const info = candidate.info;
      // The bay's dimensions may suggest a different body than the visible car.
      paint = s.parkedCars?.paintOf(candidate.index) ?? fallbackParkedPaint(info.x, info.z);
      const spec =
        s.parkedCars?.modelOf(candidate.index) ??
        carModelForFleet(s.carLibrary?.specs ?? [], info.kind, paint);
      if (!spec) return null;
      kind = spec.kind;
      model = spec.id;
      collision.takeParked(candidate.index);
      if (s.parkedCars) s.parkedCars.markTaken(candidate.index);
      else paint = parkedMask.hide(candidate.index, info).paint ?? paint;
      place = info;
      // Rows keep their places between visits, indexes only within one map version.
      key = parkedKey(info.x, info.z);
    } else {
      const peek = s.traffic?.snapshot().find(car => car.index === candidate.index);
      if (!peek?.model) return null;
      const info = s.traffic?.take(candidate.index);
      if (!info) return null;
      npc = info.npc;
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
      npc,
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

  const enterClaimed = async (
    claimed: DrivenCar & {
      npc?: import('../traffic/npc-trip').TownNpc | undefined;
      x: number;
      z: number;
      y?: number;
      yaw: number;
      speed: number;
    },
    driver: number | null,
  ): Promise<void> => {
    // The vehicle stays in the fleet and collision index while the player reaches its door.
    const { x, z, yaw, y, speed, npc, ...driven } = claimed;
    const { kind, paint, model, mesh } = driven;
    const door = doorOf(model ?? `hero/${kind}`) ?? doorOf(`hero/${kind}`)!;
    const height =
      y ??
      s.surfaceIndex.heightAt(x, z, (s.current?.y ?? Infinity) + OVERHEAD_M) ??
      s.walker!.groundAt(x, z);
    const car = s.fleet!.park({
      kind,
      paint,
      ...(model ? { model } : {}),
      mesh,
      x,
      y: height,
      z,
      yaw,
    });
    const { halfLength, halfWidth } = carHalfExtents(kind, model);
    s.collision!.addRuntime(car.id, boxFromPose(x, z, yaw, halfLength, halfWidth));
    carKeys.set(mesh, driven.key);
    s.friends?.cars?.setEnteringMesh(mesh);
    let seated = false;
    try {
      seated = await playCarEntry(s, { car, door, driver, speed, npc }, aftermath);
    } finally {
      s.friends?.cars?.setEnteringMesh(null);
    }
    if (!seated || !s.onFoot()) return;
    const drive = await ensureDrive();
    if (s.friends?.cars && !s.friends.cars.canClaim(driven.source, driven.key, driven.mesh)) {
      if (s.fleet!.remove(car.id)) {
        s.collision!.removeRuntime(car.id);
        car.mesh.dispose();
      }
      return;
    }
    if (!s.onFoot() || !s.fleet!.remove(car.id)) return;
    s.collision!.removeRuntime(car.id);
    board(drive, driven, car.x, car.z, car.yaw);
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
      await enterClaimed(claimed, candidate.source === 'traffic' ? candidate.index : null);
    });

  const enterBus = (candidate: BusTarget): Promise<void> =>
    boardOnce(async () => {
      const bus = buses.take(candidate);
      if (!bus) return;
      s.law?.offence('stealDriven');
      const { x, y, z, yaw, state } = bus.pose;
      await enterClaimed(
        {
          kind: 'van',
          paint: 0,
          model: routeBusModel(busKind(candidate)),
          mesh: bus.model.root,
          source: 'traffic',
          key: bus.key,
          x,
          y,
          z,
          yaw,
          speed: Math.max(0, state.speed),
        },
        bus.driver,
      );
    });

  const start = (): Promise<void> =>
    boardOnce(async () => {
      const car = await ensureDrive();
      const library = await loadCars(s).catch(() => null);
      // No car appears on a roof.
      if (s.law?.detained() || s.walker?.aloft()) return;
      const at = s.walker!.get();
      const start = carAtStart(s, library);
      if (s.friends?.cars && !s.friends.cars.canClaim(start.source, start.key)) return;
      restoreParkingSpace(s, start.key);
      const kind = routeBusKind(start.model);
      const mesh = kind
        ? buses.restore(start.key, kind, at.x, at.z).root
        : s.fleet!.createMesh(start.kind, start.paint, start.model);
      board(car, { ...start, mesh }, at.x, at.z, at.yaw);
      if (s.resume?.car) {
        car.chase.restore(s.resume.car.camera);
        if (s.resume.car.roof) roof.restore();
        s.touchControls.refreshCamera();
      }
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
    ownParked = parked;
    // The car stays parked where it stopped and blocks walking and driving.
    collision.addRuntime(parked.id, boxFromPose(x, z, yaw, halfLength, halfWidth));
    s.drivenCar = null;
    options.onCar(null);
    s.friends?.cars?.onPark({ x, y, z, yaw }, mesh);
    drive.setActive(false);
    walker.place(placement.x, placement.z, placement.yaw, y);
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

  /** A pump at hand goes before a car that is further away: traffic passes close to most of them. */
  const boardingTarget = () => {
    const target = roadBoardingTarget(s, buses, ownParked);
    return target && pumps.within(target.dist) ? null : target;
  };

  // Keep the action key and the prompt in agreement when a bus opens its doors
  // beside a parked car. A passenger must still be able to get off.

  const update = (dt: number): void => {
    const { collision, fleet } = s;
    aftermath.step(dt);
    heliBoarding.frame();
    gliderPlay.frame(dt);
    bungee.frame(dt);
    vitals.update(dt);
    suspension.update(dt);
    roof.update(dt);
    sinking.effects(dt);
    parkCybertruck();
    boating.frame();
    ladderClimb.animate();
    climbHint.frame(dt);
    rides.frame();
    passenger.frame();
    castleGate.frame(dt);
    streetGirls.frame(dt);
    vending.frame();
    pumps.frame(dt);
    s.holiday?.frame();
    if (pumps.busy()) {
      s.heliCandidate = null;
      return clearCandidate();
    }
    if (s.stage || s.impacts.kind() || !s.onFoot() || !collision || !fleet) {
      s.heliCandidate = null;
      if (schoolTest.prompt(hint)) {
        s.enterCandidate = null;
        hint.classList.remove('bell-chip--ladder');
        return;
      }
      clearCandidate();
      if (boating.aboard()) s.touchControls.setCanEnter(true);
      if (s.cinema && s.site === s.cinema)
        s.touchControls.setCanEnter(s.cinema.canAct(), s.cinema.atOffice() ? 'tickets' : 'enter');
      if (s.planetarium && s.site === s.planetarium)
        s.touchControls.setCanEnter(
          s.planetarium.canAct(),
          s.planetarium.watching() ? 'sky' : 'enter',
        );
      if (s.cathedral && s.site === s.cathedral)
        s.touchControls.setCanEnter(s.cathedral.canAct(), 'candle');
      return;
    }
    if (s.walker!.riding()) {
      s.heliCandidate = null;
      s.enterCandidate = null;
      hint.classList.remove('bell-chip--ladder');
      if (bungee.busy()) bungee.prompt(hint);
      else if (passenger.riding()) passenger.prompt(hint);
      else if (rides.riding()) rides.prompt(hint);
      else if (buses.aboard()) buses.prompt(hint);
      else if (s.friends?.passenger?.riding()) s.friends.passenger.prompt(hint);
      else gliderPlay.prompt(hint);
      return;
    }
    if ((s.walker!.climbing() || !busy) && ladderClimb.prompt(hint)) {
      s.heliCandidate = null;
      s.enterCandidate = null;
      hint.classList.add('bell-chip--ladder');
      return;
    }
    if (s.law?.detained()) {
      // Not even the patrol cars in the yard of the station.
      s.heliCandidate = null;
      return clearCandidate();
    }
    const { x, y, z } = s.walker!.get();
    const target = boardingTarget();
    const carDist = target?.dist;
    const near = heliBoarding.near(x, y, z);
    s.heliCandidate = near && !(carDist !== undefined && carDist <= near.dist) ? near : null;
    s.enterCandidate = !s.heliCandidate && target?.type === 'car' ? target.car : null;
    hint.classList.remove('bell-chip--ladder');
    // Match toggle(): a timetable or a nearby bike must not hide an available shop.
    if (s.heliCandidate) vehicleHint(hint, s.touchControls, 'G — сісти в гелікоптер');
    else if (bungee.prompt(hint) || gliderPlay.prompt(hint)) return;
    else if (!target && castleGate.prompt(hint)) return;
    else if (
      !target &&
      (vending.prompt(hint) || pumps.prompt(hint) || s.kicks?.prompt(hint) || s.arena?.prompt(hint))
    )
      return;
    else if (!target) vehicleHint(hint, s.touchControls, climbHint.text(), false);
    else if (target.type === 'friend') s.friends!.passenger!.prompt(hint, target.friend);
    else if (target.type === 'bus' && target.passenger) buses.prompt(hint, target.bus);
    else if (target.type === 'patrol')
      vehicleHint(
        hint,
        s.touchControls,
        target.passenger
          ? 'Поліцейська машина замкнена'
          : 'G — спробувати відібрати патрульну машину',
        !target.passenger,
      );
    else
      vehicleHint(
        hint,
        s.touchControls,
        [target.passenger ? 'G — сісти пасажиром' : 'G — сісти за кермо', climbHint.text()]
          .filter(Boolean)
          .join(' · '),
      );
    const bike = rides.reach();
    if (!s.heliCandidate && bike !== null && !(carDist !== undefined && carDist < bike))
      rides.prompt(hint);
    if (!s.heliCandidate && !target) {
      s.holiday?.prompt(hint);
      buses.prompt(hint);
    }
    if (!target && !near && !s.walker!.aloft() && boating.near(x, z))
      s.touchControls.setCanEnter(true);
  };

  return {
    wreck,
    loseSharedCar(key) {
      if (!s.drivenCar || !s.driveActive || s.friends?.cars?.keyOf(s.drivenCar.mesh) !== key)
        return;
      abortDrive(s.drivenCar);
      if (playsRough(s.look.body)) s.playerCamera.body.act('hit_body', { firm: true });
    },
    async takeSharedCar(wire, spot, key) {
      const spec = resolveCar(s, wire);
      if (!spec || busy) return false;
      let took = false;
      await boardOnce(async () => {
        const drive = await ensureDrive();
        if (!s.walkerOnRoad() || s.stage || s.impacts.kind() || s.law?.detained()) return;
        const { kind, paint, model } = spec;
        const mesh = s.fleet!.createMesh(kind, paint, model);
        s.friends?.cars?.rememberKey(mesh, key);
        board(
          drive,
          { kind, paint, ...(model && { model }), mesh, source: 'runtime', key },
          spot.x,
          spot.z,
          spot.yaw,
          false,
        );
        s.law?.offence('stealDriven');
        took = true;
      });
      return took;
    },
    eject() {
      if (s.driveActive && !sinking.active()) leave(true);
    },
    toggle() {
      if (s.impacts.kind() || s.law?.detained() || sinking.active()) return;
      if (pumps.busy()) return;
      if (s.stage) s.stage.skip();
      else if (schoolTest.toggle()) return;
      else if (s.cathedral && s.site === s.cathedral) s.cathedral.action();
      else if (s.cinema && s.site === s.cinema) s.cinema.action();
      else if (s.planetarium && s.site === s.planetarium) s.planetarium.action();
      else if (boating.aboard()) boating.leave();
      else if (rides.riding()) rides.leave();
      else if (passenger.riding()) passenger.leave();
      else if (s.friends?.passenger?.riding()) s.friends.passenger.leave();
      else if (buses.aboard()) buses.toggle();
      else if (s.driveActive) leave();
      else if (s.heliActive) heliBoarding.leave();
      else {
        if (s.onFoot() && (s.walker!.climbing() || !busy) && ladderClimb.toggle()) return;
        if (busy) return;
        const target = boardingTarget();
        const reach = rides.reach();
        if (s.onFoot() && s.heliCandidate) heliBoarding.board();
        else if (s.onFoot() && (bungee.toggle() || gliderPlay.toggle())) return;
        else if (!target && castleGate.toggle()) return;
        else if (
          !target &&
          (vending.toggle() || pumps.toggle() || s.kicks?.toggle() || s.arena?.toggle())
        )
          return;
        else if (!target && s.holiday?.toggle()) return;
        else if (s.onFoot() && reach !== null && (!target || reach < target.dist)) rides.mount();
        else if (target?.type === 'friend') s.friends!.passenger!.board(target.friend);
        else if (target?.type === 'patrol') {
          if (target.passenger) s.economy?.say('Поліцейська машина замкнена');
          else void boardOnce(() => attemptPatrol(s, target.patrol, aftermath));
        } else if (target?.type === 'bus') {
          if (target.passenger) buses.boardPassenger(target.bus);
          else void enterBus(target.bus);
        } else if (target?.type === 'car') {
          if (target.passenger) passenger.board(target.car);
          else void enter(target.car);
        } else if (s.onFoot() && !s.walker!.aloft() && boating.near(s.current!.x, s.current!.z))
          boating.board();
        // The start car failed to load: G tries again.
        else if (!s.drive && s.walker && s.params.startInCar) void start();
      }
    },
    toggleRoof: roof.toggle,
    start,
    update,
  };
}
