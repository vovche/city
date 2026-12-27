// Drivers share the crowd mesh and its LOD budget. They never enter the
// pavement simulation, so a moving driver cannot be hit by their own vehicle.
import type { CarDrivers } from '../traffic/car-renderer';
import { type Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { driverPose, steerDriver, SEATED, type DriverPose, type Seat } from './driver-pose';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { BusKind } from '../bus/types';
import type { CrowdData } from './avatars/crowd-data';
import { writeCrowdPose } from './avatars/crowd-pose';
import { ROW_FLOATS, type CrowdRenderer } from './avatars/crowd-renderer';
import type { CrowdRowPool } from './avatars/crowd-rows';
import { hasClip, type PeopleClips } from './avatars/people-clips';
import { createFigure, listFigure, type Figure } from './pedestrian-figure';
import { driverKey } from './pedestrian-guests';
import { levelFor, type CrowdBudget } from './pedestrian-lod';

const VIEW_M = 44;
interface Driver {
  seating: DriverPose;
  person: Figure;
  seen: boolean;
}
export type DriverVisit = (
  id: number,
  root: Mesh,
  kind: BusKind,
  steer: number,
  doors: number,
) => void;
export type BusDrivers = (visit: DriverVisit) => void;

interface Crowd {
  renderer: CrowdRenderer;
  data: CrowdData;
  clips: PeopleClips;
}

function sit(
  id: number,
  kind: Seat,
  { renderer, data, clips }: Crowd,
  rows: CrowdRowPool,
  evening: boolean,
  officer: boolean | 'field',
): Driver {
  const key = driverKey(id);
  const person = createFigure(
    {
      id,
      variantId: key >> 1,
      look: key % 2 ? 'b' : 'a',
      guest: true,
      driverSeed: id,
      transitDriver: typeof kind === 'string',
      officer: !!officer,
      inspector: officer === 'field',
      walking: false,
      running: false,
      distanceWalked: 0,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
    },
    data,
    clips,
    renderer,
    rows.take,
    evening,
    false,
  );
  const { pose, rig, row } = person;
  renderer.setGround(row, 0, 0, 0, 0);
  return { person, seen: true, seating: driverPose(kind, rig, pose) };
}

export function createBusDrivers(rows: CrowdRowPool) {
  const active = new Map<number, Driver>();
  const at = new Vector3();
  return {
    stale: false,
    lastRow: -1,
    draw(
      visit: BusDrivers,
      crowd: Crowd,
      eye: Vector3,
      used: { near: number; mid: number },
      budget: CrowdBudget,
      timeS: number,
      evening: boolean,
      cars?: CarDrivers,
    ) {
      const { renderer, data, clips } = crowd;
      this.stale = false;
      this.lastRow = -1;
      if (!hasClip(clips, SEATED)) return;
      for (const driver of active.values()) driver.seen = false;
      const show = (
        id: number,
        world: Matrix,
        kind: Seat,
        steer: number,
        distance: number,
        doors: number,
        officer: boolean | 'field',
      ) => {
        let driver = active.get(id);
        if (driver && driver.seating.kind !== kind) {
          rows.retire(driver.person.row);
          active.delete(id);
          driver = undefined;
          this.stale = true;
        }
        if (!driver) {
          if (!rows.free()) return;
          driver = sit(id, kind, crowd, rows, evening, officer);
          active.set(id, driver);
        }
        driver.seen = true;
        const { person, seating } = driver;
        const { pose, rig, row } = person;
        person.wanted = levelFor(distance, person.drawn, used, budget, data.nearReady);
        this.stale ||= person.wanted !== person.drawn;
        this.lastRow = Math.max(this.lastRow, row);
        steerDriver(seating, world, steer, distance, timeS, id, doors);
        writeCrowdPose(rig, pose, renderer.rows, row * ROW_FLOATS);
      };
      visit((id, root, kind, steer, doors) => {
        const distance = Vector3.Distance(root.position, eye);
        if (distance <= VIEW_M && root.isEnabled())
          show(id, root.computeWorldMatrix(true), kind, steer, distance, doors, false);
      });
      cars?.(eye, (id, world, kind, steer, officer) => {
        world.getTranslationToRef(at);
        show(id, world, kind, steer, Vector3.Distance(at, eye), 0, officer);
      });
      for (const [id, d] of active)
        if (!d.seen) {
          rows.retire(d.person.row);
          active.delete(id);
          this.stale = true;
        }
    },
    list({ data, renderer }: Crowd) {
      for (const { person } of active.values()) listFigure(person, data, renderer);
    },
  };
}
