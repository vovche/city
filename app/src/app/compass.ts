// What the direction markers point at: the day's quest, police on the player's trail and the
// useful places round about. Drawn by ui/compass.ts.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PERSON_HEIGHT, PERSON_RADIUS } from '../drive/impact-geometry';
import boatRows from '../drive/boats.json';
import { extractCityPlaces, type CityPlace } from '../drive/city-places';
import { GARAGES } from '../drive/garages';
import { MACHINES } from '../drive/machines';
import { HUNGER } from '../game/economy';
import { stationDoor } from '../site/police/site';
import { createCompass, LARGE_SCREEN, type Mark, type MarkKind } from '../ui/compass';
import { nearest, projectBounds, type Screen } from '../ui/compass-math';
import { focusDirections, STOP_SEARCH_M } from '../ui/compass-focus';
import { hungerLevel } from '../ui/hunger-text';
import { drivenSize } from './driving';
import { corridorPlaces, settlementNamesAt } from './corridor-navigation';
import type { Session } from './session';
import { AT_HOME, homeOnly } from './town';

/** The list of places is made anew this often, s; the markers move every frame. */
const PICK_EVERY_S = 0.3;
const WALKER = { length: 2 * PERSON_RADIUS, width: 2 * PERSON_RADIUS, height: PERSON_HEIGHT };
/** The marker stands this far above the ground of its place, m. */
const ABOVE_M = 2.5;
const OKHTYRKA_CITY_RADIUS_M = 3000;

interface Place {
  id: string;
  kind: MarkKind;
  icon: string;
  name?: string;
  x: number;
  z: number;
}

export function createCompassFeed(s: Session): void {
  const compass = createCompass();
  const large = matchMedia(LARGE_SCREEN);
  const view = new Vector3();
  let places: Place[] = [];
  let next = 0;
  let localSettlements: CityPlace[] | undefined;
  let minimap: DOMRect | null = null;
  let measured: string | undefined;
  let size: ReturnType<typeof drivenSize> | null = null;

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
    // The way of an order stays on the screen during a pursuit too.
    if (s.exam?.active()) add('order', '🚦', s.exam.target());
    else add('order', s.orders?.icon() ?? '', s.orders?.target() ?? null);
    if (s.law?.stars()) {
      add('police', '🚓', nearest(s.law.policeCars(), at));
      return list;
    }
    const hungry = s.scenarios.hunger && hungerLevel(s.economy?.stomach() ?? HUNGER.max) !== null;
    // A car that sways is shown the way to a repair, but not in place of the order it carries.
    if (s.suspension?.worn() && !s.orders?.target()) add('garage', '🔧', nearest(GARAGES, at));
    const onFoot = s.onFoot() && !s.driveActive && !s.heliActive;
    if (s.walk) {
      add('food', '🍔', nearest(MACHINES, at, hungry ? Infinity : STOP_SEARCH_M));
      const quest = (s.holiday?.pins() ?? []).filter(pin => !pin.done);
      add('quest', '📅', nearest(quest, at));
      if (!s.heliActive) add('heli', '🚁', s.helicopter?.pose() ?? null);
      if (onFoot && !s.walker?.riding()) {
        add('bike', '🚲', nearest(s.rides?.waiting(at.x, at.z, STOP_SEARCH_M) ?? [], at));
        add('boat', '🛶', nearest(homeOnly(boatRows), at, STOP_SEARCH_M));
        add('bus', '🚌', s.buses?.nearestStop(at.x, at.z, STOP_SEARCH_M) ?? null);
      }
      if (AT_HOME) add('station', '🚔', stationDoor());
    }
    const outskirts = Math.hypot(at.x, at.z) > OKHTYRKA_CITY_RADIUS_M;
    if (outskirts) {
      if (!localSettlements && s.worldSource) {
        const source = s.worldSource;
        localSettlements = extractCityPlaces(source.json, source.heroes).filter(
          place =>
            place.category === 'settlement' &&
            !corridorPlaces.some(
              other =>
                place.name === other.name && Math.hypot(place.x - other.x, place.z - other.z) < 500,
            ),
        );
      }
      const here = settlementNamesAt(at.x, at.z);
      const nearby = [...corridorPlaces, ...(localSettlements ?? [])]
        .filter(place => !here.has(place.name))
        .map(place => ({ ...place, far: Math.hypot(place.x - at.x, place.z - at.z) }))
        .filter(place => place.far > 100)
        .sort((a, b) => a.far - b.far);
      for (const { id, name, x, z } of nearby)
        list.push({ id, kind: 'settlement', icon: '', name, x, z });
    }
    return focusDirections(list, at, onFoot, hungry);
  };

  const frame = (): void => {
    const camera = s.scene.activeCamera;
    const at = player();
    const playing = !s.editor && !s.site && !s.replays?.playing && !s.keyboardOwned();
    if (
      !large.matches ||
      !camera ||
      !at ||
      !playing ||
      s.hud.minimal ||
      s.hud.hudHidden ||
      s.impacts.kind() ||
      document.body.classList.contains('bell--touch') ||
      document.getElementById('bell-loading')
    ) {
      compass.hide();
      return;
    }
    const now = performance.now() / 1000;
    if (now >= next) {
      next = now + PICK_EVERY_S;
      places = pick(at);
      // Read the HUD bounds at the slow target refresh rate, before writing any markers.
      minimap =
        places.length && s.driveActive
          ? (document.getElementById('bell-drive-map')?.getBoundingClientRect() ?? null)
          : null;
    }
    if (!places.length) {
      compass.hide();
      return;
    }
    const matrix = camera.getViewMatrix(true);
    const forward = s.scene.useRightHandedSystem ? -1 : 1;
    const eye = camera.globalPosition;
    const marks: Mark[] = places.map(({ id, kind, icon, name, x, z }) => {
      const ground =
        kind === 'settlement'
          ? eye.y - ABOVE_M
          : (s.surfaceIndex.heightAt(x, z) ?? eye.y - ABOVE_M);
      Vector3.TransformCoordinatesFromFloatsToRef(x, ground + ABOVE_M, z, matrix, view);
      const seen = { side: view.x, up: view.y, ahead: view.z * forward };
      return { id, kind, icon, name, seen, far: Math.hypot(x - at.x, z - at.z) };
    });
    const screen: Screen = { width: innerWidth, height: innerHeight, fov: camera.fov, minimap };
    screen.cabin =
      s.playerCamera.shown === 'first' &&
      !!(s.localCarPassenger?.() || s.friends?.passenger?.riding() || s.buses?.aboard());
    if (s.driveActive && s.drive?.chase.view === 'cockpit') screen.cabin = true;
    else if (s.driveActive && s.drive && s.drivenCar) {
      const model = s.drivenCar.model ?? s.drivenCar.kind;
      if (measured !== model || !size) {
        measured = model;
        size = drivenSize(s);
      }
      screen.subject = projectBounds(s.drive.pose(), size, screen, matrix.m, forward);
    } else if (s.current && s.onFoot() && s.playerCamera.shown !== 'first' && !s.buses?.aboard()) {
      screen.subject = projectBounds(s.current, WALKER, screen, matrix.m, forward);
    }
    compass.show(marks, screen);
  };

  const observer = s.scene.onBeforeRenderObservable.add(frame);
  s.onDispose(() => {
    s.scene.onBeforeRenderObservable.remove(observer);
    compass.dispose();
  });
}
