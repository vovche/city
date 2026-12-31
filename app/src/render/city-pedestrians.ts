// People on the pavements around the viewer. The simulation says who stands where; here everybody
// gets a row of the crowd renderer, a level of detail and a pose. The whole crowd is two draws:
// figures and their soft shadows.
import { STREET_PEOPLE } from '../net/street';
import { BONE_FLOATS } from './avatars/crowd-pose';
import { ANCHOR_BASE } from './avatars/crowd-format';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { Scene } from '@babylonjs/core/scene';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import type { CityCollision } from '../drive/city-collision';
import type { MovingBody } from '../drive/impact-geometry';
import { parseCrowd, type CrowdData } from './avatars/crowd-data';
import { CROWD_ROWS } from './avatars/crowd-material';
import { createNearSteps } from './avatars/crowd-near';
import { createCrowdRenderer, ROW_FLOATS, type CrowdRenderer } from './avatars/crowd-renderer';
import type { CarDrivers } from '../traffic/car-renderer';
import { createBusDrivers, type BusDrivers } from './bus-drivers';
import { createCrowdRowPool } from './avatars/crowd-rows';
import { readPeopleFile } from './avatars/people-assets';
import type { PeopleClips } from './avatars/people-clips';
import { loadClips, loadMoves } from './avatars/people-motion';
import type { Spot, StrikeResult } from './pedestrian-deeds';
import {
  createFigure,
  followRain,
  listFigure,
  placeInClip,
  poseFigure,
  turnLevel,
  type Figure,
} from './pedestrian-figure';
import type { Guest } from './pedestrian-guests';
import type { PedestrianSim } from './pedestrian-sim';
import {
  nearestInFront,
  nearestOnRay,
  type Feet,
  type PersonHit,
  type Sight,
} from './pedestrian-pick';
import { createGroundProbe, type GroundProbe } from './pedestrian-ground';
import { CROWD_BUDGET, levelFor, listDue, onScreen, poseEvery, wantsNear } from './pedestrian-lod';
import type { PedestrianSurface } from './pedestrian-network';
import { createPedestrianSim, type SimPed } from './pedestrian-sim';
import { snapshotPedestrians, type PedestrianDebug } from './pedestrian-snapshot';
import type { RoadRules } from '../traffic/road-rules';
import type { Quality } from './quality-levels';

export interface CityPedestrians {
  street: PedestrianSim['street'];
  update(
    dt: number,
    viewerX: number,
    viewerZ: number,
    viewerYaw: number,
    /** Sweeps of moving vehicles during this step; contact knocks people down. */
    vehicles?: readonly MovingBody[],
    /** Footprint of the stationary player car: nobody walks or stands up into it. */
    stoppedCar?: MovingBody | null,
    /** Stand at rest, still drawing people in view as the camera turns. */
    observing?: boolean,
  ): void;
  count(): number;
  snapshot(): PedestrianDebug;
  /** Test/perf seam: force N pedestrians across the camera view, null restores density. */
  force(count: number | null): void;
  /** The player on foot, whom fighters look for; null in a car. */
  setHero(at: Spot | null): void;
  /** Whom a look or a tap means, within `reach` of `from`. */
  pick(sight: Sight, from: Feet, reach: number): PersonHit | null;
  /** The nearest person within `reach` of the player and roughly in front of them. */
  inFront(from: Feet, yaw: number, reach: number): PersonHit | null;
  /** Where somebody is now; null when they have gone. */
  personAt(id: number): { x: number; y: number; z: number; officer: boolean } | null;
  /** Everybody around, officers too. */
  people(): IterableIterator<SimPed>;
  walkingSpace: PedestrianSim['walkingSpace'];
  /** Draws nobody until the next update. */
  hide(): void;
  addOfficer: PedestrianSim['addOfficer'];
  keep: PedestrianSim['keep'];
  sendAway: PedestrianSim['sendAway'];
  panic: PedestrianSim['panic'];
  casualties: PedestrianSim['casualties'];
  carry: PedestrianSim['carry'];
  take: PedestrianSim['take'];
  /** Where the pointing hand of somebody drawn is, or null. */
  handOf(id: number): { x: number; y: number; z: number } | null;
  /** Everybody who fights the player gives up. */
  calm(): void;
  /** The player hits somebody from there. */
  strike(id: number, from: Spot, heavy: boolean): StrikeResult;
  /** The player says boo: they jump and run off. */
  scare(id: number, from: Spot): void;
  /** The driver of a car, for the scene that takes it; null where nobody can appear. */
  addDriver(
    seed: number,
    x: number,
    z: number,
    role?: 'patrol' | 'bus',
    npc?: import('../traffic/npc-trip').TownNpc | undefined,
  ): Guest | null;
  /** Another time of day: shadows at once; fewer people and other clothes for those who come from now on. */
  setTime(time: PedestrianOptions['time']): void;
  dispose(): void;
}

export interface PedestrianOptions {
  roomSeed?: number | undefined;
  following?: () => boolean;
  drivers?: BusDrivers;
  carDrivers?: CarDrivers;
  quality(): Quality;
  /** The hour of the city: evenings have pale shadows. */
  time: 'day' | 'dusk' | 'night';
  sun: DirectionalLight;
  /** What people stand on when the town has no meshes to ask. */
  ground?: GroundProbe;
  /** A passer-by hits the player back. */
  onBlow?(from: Spot): void;
  /** The car driven by the local player knocked somebody down. */
  onKnock?(officer: boolean): void;
  /** Whether it rains now: umbrellas are open only then. */
  raining?(): boolean;
  /** Water: nobody walks there. */
  wet?(x: number, z: number): boolean;
  /** Zebras and lights people cross by. */
  rules?: RoadRules;
}
const SHADOW_STRENGTH = { day: 1, dusk: 0.55, night: 0.2 };

interface Ranked {
  ped: SimPed;
  figure: Figure;
  distanceM: number;
}

export function createCityPedestrians(
  scene: Scene,
  collision: CityCollision,
  surface: PedestrianSurface,
  options: PedestrianOptions,
): CityPedestrians {
  const groundProbe = options.ground ?? createGroundProbe(scene);
  const sim = createPedestrianSim(
    collision,
    surface,
    groundProbe.isWalkable,
    groundProbe.surfaceYAt,
    () => (options.roomSeed === undefined ? CROWD_BUDGET[options.quality()].people : STREET_PEOPLE),
    {
      roomSeed: options.roomSeed,
      following: options.following,
      placeIn(ped, clip, timeS) {
        const figure = figures.get(ped.id);
        return figure ? placeInClip(figure, clip, timeS) : null;
      },
      onBlow: ped => options.onBlow?.(ped),
      onKnock: ped => options.onKnock?.(ped.officer),
      ...(options.wet && { wet: options.wet }),
      ...(options.rules && { rules: options.rules }),
    },
  );
  sim.setHour(options.time);
  const figures = new Map<number, Figure>();
  const models = new WeakMap<Figure, number>();
  const rowPool = createCrowdRowPool(CROWD_ROWS);
  const drivers = createBusDrivers(rowPool);
  const ranked: Ranked[] = [];
  const used = { near: 0, mid: 0 };
  let hour = options.time;
  let crowd: { data: CrowdData; clips: PeopleClips; renderer: CrowdRenderer } | null = null;
  let nearAsked = false;
  /** Unpacks the full bodies, one step per frame; null = nothing to do. */
  let nearStep: (() => boolean) | null = null;
  let timeS = 0;
  let frame = 0;
  let listAgeS = 0;
  let listStale = false;
  let disposed = false;

  Promise.all([
    readPeopleFile('crowd/crowd.bin').then(file => parseCrowd(file, MeshoptDecoder)),
    loadClips(),
  ])
    .then(([data, clips]) => {
      if (disposed || scene.isDisposed) return;
      const renderer = createCrowdRenderer(scene, data);
      renderer.shadows.setSun(options.sun.direction, SHADOW_STRENGTH[hour]);
      crowd = { data, clips, renderer };
      askForNear(crowd);
      void loadMoves(clips);
    })
    .catch((error: unknown) => console.warn(`pedestrians: ${String(error)}`));

  const nearFailed = (error: unknown): void => {
    nearStep = null;
    console.warn(`pedestrians nearby: ${String(error)}`);
  };
  /** Full bodies are fetched while the city loads, or once the quality is raised to use them. */
  function askForNear({ data, renderer }: { data: CrowdData; renderer: CrowdRenderer }): void {
    if (nearAsked || !wantsNear(options.quality())) return;
    nearAsked = true;
    readPeopleFile('crowd/crowd-near.bin')
      .then(file => {
        if (!disposed)
          nearStep = createNearSteps(data, file, MeshoptDecoder, renderer.uploadGeometry);
      })
      .catch(nearFailed);
  }
  const unpackNear = (): void => {
    try {
      if (nearStep?.()) nearStep = null;
    } catch (error) {
      nearFailed(error);
    }
  };

  const remove = (id: number, figure: Figure, renderer: CrowdRenderer): void => {
    for (const row of figure.pet ? [figure.row, figure.pet.row] : [figure.row]) {
      rowPool.retire(row);
      renderer.setGround(row, 0, 0, 0, 0);
    }
    figures.delete(id);
    listStale = true;
  };

  const draw = (
    dt: number,
    viewerX: number,
    viewerZ: number,
    viewerYaw: number,
    observing: boolean,
  ): void => {
    if (!crowd) return;
    const { data, clips, renderer } = crowd;
    askForNear(crowd);
    unpackNear();
    for (const [id, figure] of figures) if (!sim.get(id)) remove(id, figure, renderer);
    const budget = CROWD_BUDGET[options.quality()];
    const eye = scene.activeCamera?.globalPosition;
    const eyeY = eye?.y ?? 0;
    const fx = -Math.sin(viewerYaw);
    const fz = -Math.cos(viewerYaw);

    let count = 0;
    const raining = options.raining?.() ?? false;
    for (const ped of sim.values()) {
      let figure = figures.get(ped.id);
      if (figure && models.get(figure) !== ped.key) {
        remove(ped.id, figure, renderer);
        figure = undefined;
      }
      if (!figure) {
        if (rowPool.free() < 2) continue;
        figure = createFigure(ped, data, clips, renderer, rowPool.take, hour !== 'day', raining);
        models.set(figure, ped.key);
        figures.set(ped.id, figure);
      }
      if (followRain(figure, ped, renderer, hour !== 'day', raining)) listStale = true;
      const flat = Math.hypot(ped.x - viewerX, ped.z - viewerZ);
      const place = (ranked[count++] ??= { ped, figure, distanceM: 0 });
      place.ped = ped;
      place.figure = figure;
      place.distanceM = Math.hypot(flat, eyeY - ped.y);
    }
    ranked.length = count;
    // Nearly sorted from the last frame's order of the simulation; the nearest choose first.
    ranked.sort((a, b) => a.distanceM - b.distanceM);

    used.near = used.mid = 0;
    let appeared = false;
    let lastRow = -1;
    for (const { ped, figure, distanceM } of ranked) {
      const ahead = (ped.x - viewerX) * fx + (ped.z - viewerZ) * fz;
      const visible = onScreen(ahead, distanceM);
      const level = visible
        ? levelFor(distanceM, figure.drawn, used, budget, data.nearReady)
        : null;
      const isNew = visible && figure.drawn === null;
      appeared ||= isNew;
      if (turnLevel(figure, level, renderer, dt)) listStale = true;
      const every = poseEvery(distanceM, visible);
      figure.sincePoseS += dt;
      if (isNew || (frame + figure.row) % every === 0) {
        const friend = ped.mood.company === 'none' ? undefined : sim.get(ped.mood.partner);
        const partner = friend && figures.get(friend.id);
        poseFigure(
          figure,
          ped,
          renderer,
          eyeY,
          timeS,
          figure.sincePoseS,
          observing,
          friend && partner ? { ped: friend, habit: partner.habit } : undefined,
        );
        figure.sincePoseS = 0;
      }
      lastRow = Math.max(lastRow, figure.row, figure.pet?.row ?? 0);
    }
    if (options.drivers && eye) {
      drivers.draw(
        options.drivers,
        crowd,
        eye,
        used,
        budget,
        timeS,
        dt,
        hour !== 'day',
        options.carDrivers,
        { x: fx, z: fz },
      );
      lastRow = Math.max(lastRow, drivers.lastRow);
      listStale ||= drivers.stale;
      appeared ||= drivers.appeared;
    }
    listAgeS += dt;
    if (listDue(listStale, appeared, listAgeS)) {
      listAgeS = 0;
      listStale = false;
      renderer.beginList();
      for (const { figure } of ranked) listFigure(figure, data, renderer);
      drivers.list(crowd);
      renderer.endList();
      rowPool.release();
    }
    // After the list: it starts and ends the changes of level the rows tell about.
    renderer.uploadRows(0, lastRow + 1);
    renderer.shadows.setRows(lastRow + 1);
    if (eye) renderer.shadows.setEye(eye);
  };

  return {
    update(dt, viewerX, viewerZ, viewerYaw, vehicles, stoppedCar, observing = false): void {
      if (disposed) return;
      const drawS = Math.min(0.1, Math.max(0, Number.isFinite(dt) ? dt : 0));
      const step = observing ? 0 : drawS;
      timeS += step;
      frame++;
      sim.update(step, viewerX, viewerZ, viewerYaw, vehicles, stoppedCar);
      draw(drawS, viewerX, viewerZ, viewerYaw, observing);
    },
    street: sim.street,
    count: () => sim.count(),
    snapshot: () => snapshotPedestrians(scene, sim, figures),
    force(count: number | null): void {
      if (!disposed) sim.force(count);
    },
    setHero: sim.setHero,
    pick: (sight, from, reach) => nearestOnRay(sim.values(), sight, from, reach),
    inFront: (from, yaw, reach) => nearestInFront(sim.values(), from, yaw, reach),
    personAt: id => sim.get(id) ?? null,
    strike: sim.strike,
    scare: sim.scare,
    addDriver: sim.addDriver,
    addOfficer: sim.addOfficer,
    keep: sim.keep,
    sendAway: sim.sendAway,
    panic: sim.panic,
    casualties: sim.casualties,
    carry: sim.carry,
    take: sim.take,
    handOf(id) {
      const ped = sim.get(id);
      const row = ped && figures.get(id)?.row;
      if (!crowd || row === undefined) return null;
      const at = row * ROW_FLOATS + ANCHOR_BASE * BONE_FLOATS + 4;
      const { rows } = crowd.renderer;
      return { x: rows[at]!, y: rows[at + 1]!, z: rows[at + 2]! };
    },
    calm: sim.calm,
    people: () => sim.values(),
    walkingSpace: sim.walkingSpace,
    hide() {
      if (!crowd) return;
      crowd.renderer.beginList();
      crowd.renderer.endList();
      crowd.renderer.shadows.setRows(0);
      for (const figure of figures.values()) figure.drawn = null;
      listStale = true;
      listAgeS = Infinity;
    },
    setTime(time): void {
      hour = time;
      sim.setHour(time);
      crowd?.renderer.shadows.setSun(options.sun.direction, SHADOW_STRENGTH[time]);
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      figures.clear();
      crowd?.renderer.dispose();
      crowd = null;
      sim.dispose();
    },
  };
}
