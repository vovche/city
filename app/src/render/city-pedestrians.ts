// People on the pavements around the viewer. The simulation says who stands where; here everybody
// gets a row of the crowd renderer, a level of detail and a pose. The whole crowd is two draws:
// figures and their soft shadows.
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { Scene } from '@babylonjs/core/scene';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import type { CityCollision } from '../drive/city-collision';
import type { MovingBody } from '../drive/impact-geometry';
import { parseCrowd, type CrowdData } from './avatars/crowd-data';
import { CROWD_ROWS } from './avatars/crowd-material';
import { createNearSteps } from './avatars/crowd-near';
import { createCrowdRenderer, type CrowdRenderer } from './avatars/crowd-renderer';
import { createCrowdRowPool } from './avatars/crowd-rows';
import { clipData } from './avatars/people-anim';
import { readPeopleFile } from './avatars/people-assets';
import { createFigure, listFigure, poseFigure, type Figure } from './pedestrian-figure';
import { createGroundProbe, type GroundProbe } from './pedestrian-ground';
import { CROWD_BUDGET, levelFor, listDue, onScreen, poseEvery, wantsNear } from './pedestrian-lod';
import type { PedestrianSurface } from './pedestrian-network';
import { createPedestrianSim, type SimPed } from './pedestrian-sim';
import { snapshotPedestrians, type PedestrianDebug } from './pedestrian-snapshot';
import type { Quality } from './quality-levels';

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

export interface PedestrianOptions {
  quality(): Quality;
  /** The hour of the city: evenings have umbrellas and pale shadows. */
  time: 'day' | 'dusk' | 'night';
  sun: DirectionalLight;
  /** What people stand on when the town has no meshes to ask. */
  ground?: GroundProbe;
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
    () => CROWD_BUDGET[options.quality()].people,
  );
  const figures = new Map<number, Figure>();
  const rowPool = createCrowdRowPool(CROWD_ROWS);
  const ranked: Ranked[] = [];
  const used = { near: 0, mid: 0 };
  const evening = options.time !== 'day';
  let crowd: { data: CrowdData; renderer: CrowdRenderer } | null = null;
  let nearAsked = false;
  /** Unpacks the full bodies, one step per frame; null = nothing to do. */
  let nearStep: (() => boolean) | null = null;
  let timeS = 0;
  let frame = 0;
  let listAgeS = 0;
  let listStale = false;
  let disposed = false;

  readPeopleFile('crowd/crowd.bin')
    .then(file => parseCrowd(file, MeshoptDecoder))
    .then(data => {
      if (disposed || scene.isDisposed) return;
      const renderer = createCrowdRenderer(scene, data);
      renderer.shadows.setSun(options.sun.direction, SHADOW_STRENGTH[options.time]);
      // Unpacked here, not when the first person is posed while driving.
      clipData();
      crowd = { data, renderer };
      askForNear(crowd);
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

  const draw = (dt: number, viewerX: number, viewerZ: number, viewerYaw: number): void => {
    if (!crowd) return;
    const { data, renderer } = crowd;
    askForNear(crowd);
    unpackNear();
    for (const [id, figure] of figures) if (!sim.get(id)) remove(id, figure, renderer);
    const budget = CROWD_BUDGET[options.quality()];
    const eye = scene.activeCamera?.globalPosition;
    const eyeY = eye?.y ?? 0;
    const fx = -Math.sin(viewerYaw);
    const fz = -Math.cos(viewerYaw);

    let count = 0;
    for (const ped of sim.values()) {
      let figure = figures.get(ped.id);
      if (!figure) {
        if (rowPool.free() < 2) continue;
        figure = createFigure(ped, data, renderer, rowPool.take, evening);
        figures.set(ped.id, figure);
      }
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
      figure.wanted = visible
        ? levelFor(distanceM, figure.drawn, used, budget, data.nearReady)
        : null;
      const isNew = visible && figure.drawn === null;
      appeared ||= isNew;
      listStale ||= figure.wanted !== figure.drawn;
      const every = poseEvery(distanceM, visible);
      figure.sincePoseS += dt;
      if (isNew || (frame + figure.row) % every === 0) {
        poseFigure(figure, ped, renderer, eyeY, timeS, figure.sincePoseS);
        figure.sincePoseS = 0;
      }
      lastRow = Math.max(lastRow, figure.row, figure.pet?.row ?? 0);
    }
    renderer.uploadRows(0, lastRow + 1);
    renderer.shadows.setRows(lastRow + 1);
    if (eye) renderer.shadows.setEye(eye);

    listAgeS += dt;
    if (!listDue(listStale, appeared, listAgeS)) return;
    listAgeS = 0;
    listStale = false;
    renderer.beginList();
    for (const { figure } of ranked) listFigure(figure, data, renderer);
    renderer.endList();
    rowPool.release();
  };

  return {
    update(dt, viewerX, viewerZ, viewerYaw, vehicles, stoppedCar): void {
      if (disposed) return;
      const step = Math.min(0.1, Math.max(0, Number.isFinite(dt) ? dt : 0));
      timeS += step;
      frame++;
      sim.update(step, viewerX, viewerZ, viewerYaw, vehicles, stoppedCar);
      draw(step, viewerX, viewerZ, viewerYaw);
    },
    count: () => sim.count(),
    snapshot: () => snapshotPedestrians(scene, sim, figures),
    force(count: number | null): void {
      if (!disposed) sim.force(count);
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
