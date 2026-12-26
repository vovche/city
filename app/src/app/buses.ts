// The buses in the running game. Their places come from the timetable, so only those near the
// player are drawn and solid; the one the player is on is always there.
import { busLines, busTime, NETWORK } from '../bus/network';
import { SHAPES } from '../bus/seats';
import type { BusState, Line } from '../bus/timetable';
import type { BusStop } from '../bus/types';
import { loadDriveData } from '../drive/drive-data';
import { boxFromPose } from '../drive/city-collision';
import { createBusModel, type BusModel } from '../render/bus-mesh';
import { createStopModel, type StopModel } from '../render/bus-stop-mesh';
import { createRoadHeight, type RoadHeight } from '../traffic/traffic-height';
import type { RoadBody } from '../traffic/traffic-bodies';
import { createBusRide, type BusRide } from './bus-ride';
import type { Session } from './session';

/** Buses and stops this near the player are drawn, m; a little more before they go again. */
const SHOW_M = 450;
const KEEP_M = 520;
/** Buses this near are solid, m. */
const SOLID_M = 80;
const RUNTIME_ID = 700_000;
/** Buses closer than this would be inside one another, m. */
const OVERLAP_M = 11;

export interface BusPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Nose up, rad. */
  pitch: number;
  state: BusState;
}

export interface BusAt {
  line: Line;
  bus: number;
}

export interface Buses extends BusRide {
  /** The nearest stop sign, for the direction markers. */
  nearestStop(x: number, z: number, within: number): BusStop | null;
  /** The bus the other drivers have to keep off, or null. */
  roadBody(): RoadBody | null;
}

export interface BusWorld {
  /** Where a bus is now; null until the road is known. */
  pose(at: BusAt, time: number): BusPose | null;
  /** Buses drawn now. */
  near(): readonly BusAt[];
  /** The model of one bus, made when first asked for. */
  model(at: BusAt): BusModel;
}

const keyOf = ({ line, bus }: BusAt): string => `${line.route.id}:${bus}`;

export function createBuses(s: Session): Buses {
  const lines = busLines();
  let height: RoadHeight | null = null;
  let asked = false;
  const models = new Map<string, { model: BusModel; towards: string; metres: number }>();
  const stops = new Map<string, StopModel>();
  let near: BusAt[] = [];
  const solid = new Set<number>();
  let body: RoadBody | null = null;
  let hidden = false;
  let disposed = false;

  const loadRoad = (): void => {
    if (disposed || asked || !s.collision) return;
    asked = true;
    loadDriveData(`${s.cityRoot}/drive.json`)
      .then(data => {
        if (disposed) return;
        height = createRoadHeight(data as Parameters<typeof createRoadHeight>[0], s.surfaceIndex);
      })
      .catch((error: unknown) => {
        if (disposed) return;
        asked = false;
        console.warn(`buses: ${String(error)}`);
      });
  };

  const pose = ({ line, bus }: BusAt, time: number): BusPose | null => {
    if (!height) return null;
    const state = line.state(bus, time);
    const { x, z, yaw } = line.path.pose(state.s);
    const half = SHAPES[line.route.kind].length / 2 - 1.5;
    const front = line.path.at(state.s + half);
    const back = line.path.at(state.s - half);
    const rise = height(front.x, front.z) - height(back.x, back.z);
    return {
      x,
      y: (height(front.x, front.z) + height(back.x, back.z)) / 2,
      z,
      yaw,
      pitch: Math.atan2(rise, half * 2),
      state,
    };
  };

  /** The destination shows the way the bus goes now, so the model is remade at a terminal. */
  const model = (at: BusAt): BusModel => {
    const key = keyOf(at);
    const { route } = at.line;
    const towards = route.stops[at.line.state(at.bus, busTime()).next]!.towards;
    let made = models.get(key);
    if (made && made.towards !== towards) {
      made.model.dispose();
      made = undefined;
    }
    if (!made) {
      const next = createBusModel(s.scene, route.kind, route.number, towards);
      if (hidden) next.setShown(false);
      made = { model: next, towards, metres: 0 };
      models.set(key, made);
    }
    return made.model;
  };

  const focus = (): { x: number; z: number } | null => {
    if (s.heliActive && s.helicopter) return s.helicopter.pose();
    if (s.driveActive && s.drive) return s.drive.pose();
    return s.walk ? s.current : (s.scene.activeCamera?.globalPosition ?? null);
  };

  const unsolid = (id: number): void => {
    if (solid.delete(id)) s.collision?.removeRuntime(id);
  };

  const showStops = (at: { x: number; z: number }): void => {
    for (const stop of NETWORK.stops) {
      const far = Math.hypot(stop.x - at.x, stop.z - at.z);
      let made = stops.get(stop.id);
      if (!made && far < SHOW_M) {
        const numbers = NETWORK.routes
          .filter(route => route.stops.some(entry => entry.stop === stop.id))
          .map(route => `№${route.number}`)
          .join(' ');
        made = createStopModel(s.scene, stop.name, numbers, stop.shelter);
        made.root.position.set(stop.x, 0, stop.z);
        made.root.rotation.y = stop.yaw;
        if (hidden) made.root.setEnabled(false);
        stops.set(stop.id, made);
      } else if (made && far > KEEP_M) {
        made.dispose();
        stops.delete(stop.id);
        continue;
      }
      // The drawn ground arrives later than the sign.
      if (made) made.root.position.y = height!(stop.x, stop.z) - 0.1;
    }
  };

  const world: BusWorld = { pose, near: () => near, model };
  const ride = createBusRide(s, world);

  const frame = (): void => {
    loadRoad();
    const at = focus();
    if (!height || !at) return;
    showStops(at);
    const time = busTime();
    const mine = ride.where();
    const own = mine && pose(mine, time);
    const shown = new Set<string>();
    const next: BusAt[] = [];
    let closest = SOLID_M;
    body = null;
    let index = 0;
    for (const line of lines) {
      const shape = SHAPES[line.route.kind];
      for (let bus = 0; bus < line.buses; bus++, index++) {
        const here = { line, bus };
        const key = keyOf(here);
        const ridden = mine !== null && keyOf(mine) === key;
        const { x, z } = line.path.at(line.state(bus, time).s);
        const far = Math.hypot(x - at.x, z - at.z);
        if (!ridden && far > (models.has(key) ? KEEP_M : SHOW_M)) {
          unsolid(RUNTIME_ID + index);
          continue;
        }
        const place = pose(here, time)!;
        // Where two routes share a street, another bus is never drawn inside the player's.
        if (!ridden && own && Math.hypot(place.x - own.x, place.z - own.z) < OVERLAP_M) {
          unsolid(RUNTIME_ID + index);
          continue;
        }
        shown.add(key);
        next.push(here);
        const drawn = model(here);
        if (far < closest) {
          closest = far;
          body = {
            x: place.x,
            z: place.z,
            yaw: place.yaw,
            length: shape.length,
            width: shape.width,
            vx: -Math.sin(place.yaw) * place.state.speed,
            vz: -Math.cos(place.yaw) * place.state.speed,
          };
        }
        // The ridden bus is placed with the camera (bus-ride.ts).
        if (ridden) {
          unsolid(RUNTIME_ID + index);
          continue;
        }
        drawn.root.position.set(place.x, place.y, place.z);
        drawn.root.rotation.set(place.pitch, place.yaw, 0);
        const entry = models.get(key)!;
        entry.metres = place.state.s;
        drawn.set(place.state.doors, entry.metres);
        if (s.collision && far < SOLID_M) {
          const box = boxFromPose(place.x, place.z, place.yaw, shape.length / 2, shape.width / 2);
          s.collision.addRuntime(RUNTIME_ID + index, box);
          solid.add(RUNTIME_ID + index);
        } else unsolid(RUNTIME_ID + index);
      }
    }
    near = next;
    for (const [key, { model: old }] of models) {
      if (shown.has(key)) continue;
      old.dispose();
      models.delete(key);
    }
  };

  // Replays and the editor have no buses: they stand still there.
  const observer = s.scene.onBeforeRenderObservable.add(() => {
    const hide = Boolean(s.replays?.playing || s.editor);
    if (hide === hidden) return;
    hidden = hide;
    for (const { model: drawn } of models.values()) drawn.setShown(!hide);
    for (const stop of stops.values()) stop.root.setEnabled(!hide);
  });

  s.onDispose(() => {
    disposed = true;
    s.scene.onBeforeRenderObservable.remove(observer);
    for (const id of [...solid]) unsolid(id);
    for (const { model: drawn } of models.values()) drawn.dispose();
    models.clear();
    for (const stop of stops.values()) stop.dispose();
    stops.clear();
    near = [];
    body = null;
  });

  return {
    ...ride,
    frame() {
      frame();
      ride.frame();
    },
    nearestStop(x, z, within) {
      let best: BusStop | null = null;
      let far = within;
      for (const stop of NETWORK.stops) {
        const d = Math.hypot(stop.x - x, stop.z - z);
        if (d < far) [best, far] = [stop, d];
      }
      return best;
    },
    roadBody: () => body,
  };
}
