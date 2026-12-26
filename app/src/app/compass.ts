// What the direction markers point at: the day's quest, police on the player's trail and the
// useful places round about. Drawn by ui/compass.ts.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import boatRows from '../drive/boats.json';
import MACHINES from '../drive/vending-spots.json';
import { HUNGER } from '../game/economy';
import { stationDoor } from '../site/police/site';
import { createCompass, LARGE_SCREEN, type Mark, type MarkKind } from '../ui/compass';
import { nearest } from '../ui/compass-math';
import { hungerLevel } from '../ui/hunger-text';
import type { Session } from './session';

/** The list of places is made anew this often, s; the markers move every frame. */
const PICK_EVERY_S = 0.3;
/** Places further than this are not worth a marker, m. */
const WITHIN_M = { food: 1500, bike: 1000, boat: 1000, station: 2000, bus: 600 } as const;
const CHASERS = 3;
/** The marker stands this far above the ground of its place, m. */
const ABOVE_M = 2.5;

interface Place {
  id: string;
  kind: MarkKind;
  icon: string;
  x: number;
  z: number;
}

export function createCompassFeed(s: Session): void {
  const compass = createCompass();
  const large = matchMedia(LARGE_SCREEN);
  const view = new Vector3();
  let places: Place[] = [];
  let next = 0;

  const player = (): { x: number; z: number } | null => {
    if (s.heliActive && s.helicopter) return s.helicopter.pose();
    if (s.driveActive && s.drive) return s.drive.pose();
    return s.walk ? s.current : (s.scene.activeCamera?.globalPosition ?? null);
  };

  const pick = (at: { x: number; z: number }): Place[] => {
    const list: Place[] = [];
    const add = (kind: MarkKind, icon: string, spot: { x: number; z: number } | null, id = '') => {
      if (spot) list.push({ id: kind + id, kind, icon, x: spot.x, z: spot.z });
    };
    const hungry = s.hungerOn && hungerLevel(s.economy?.stomach() ?? HUNGER.max) !== null;
    // A hungry player is shown food first, however far.
    if (hungry) add('food', '🍔', nearest(MACHINES, at));
    const quest = (s.holiday?.pins() ?? []).filter(pin => !pin.done);
    add('quest', '📅', nearest(quest, at));
    if (s.law?.stars()) {
      [...s.law.policeCars()]
        .sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))
        .slice(0, CHASERS)
        .forEach((car, i) => add('police', '🚓', car, String(i)));
    }
    const onFoot = s.onFoot() && !s.driveActive && !s.heliActive;
    if (!s.heliActive) add('heli', '🚁', s.helicopter?.pose() ?? null);
    if (!hungry) add('food', '🍔', nearest(MACHINES, at, WITHIN_M.food));
    if (onFoot && !s.walker?.riding()) {
      add('bike', '🚲', nearest(s.rides?.waiting(at.x, at.z, WITHIN_M.bike) ?? [], at));
      add('boat', '🛶', nearest(boatRows, at, WITHIN_M.boat));
      add('bus', '🚌', s.buses?.nearestStop(at.x, at.z, WITHIN_M.bus) ?? null);
    }
    add('station', '🚔', nearest([stationDoor()], at, WITHIN_M.station));
    return list;
  };

  const frame = (): void => {
    const camera = s.scene.activeCamera;
    const at = player();
    const playing = s.walk && !s.editor && !s.site && !s.replays?.playing && !s.keyboardOwned();
    if (!large.matches || !camera || !at || !playing || document.getElementById('bell-loading')) {
      compass.hide();
      return;
    }
    const now = performance.now() / 1000;
    if (now >= next) {
      next = now + PICK_EVERY_S;
      places = pick(at);
    }
    const matrix = camera.getViewMatrix(true);
    const forward = s.scene.useRightHandedSystem ? -1 : 1;
    const eye = camera.globalPosition;
    const marks: Mark[] = places.map(({ id, kind, icon, x, z }) => {
      const ground = s.surfaceIndex.heightAt(x, z) ?? eye.y - ABOVE_M;
      Vector3.TransformCoordinatesFromFloatsToRef(x, ground + ABOVE_M, z, matrix, view);
      const seen = { side: view.x, up: view.y, ahead: view.z * forward };
      return { id, kind, icon, seen, far: Math.hypot(x - at.x, z - at.z) };
    });
    compass.show(marks, { width: innerWidth, height: innerHeight, fov: camera.fov });
  };

  const observer = s.scene.onBeforeRenderObservable.add(frame);
  s.onDispose(() => {
    s.scene.onBeforeRenderObservable.remove(observer);
    compass.dispose();
  });
}
