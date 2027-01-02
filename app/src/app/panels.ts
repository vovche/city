// The city's own panels, which need the loaded map: place name, map (M) and coordinates.
import { extractCityPlaces, readCityMapBounds } from '../drive/city-places';
import { createDriveHud, type DriveHud } from '../drive/drive-hud';
import { createStreetLocator } from '../drive/street-locator';
import { squareName } from '../site/yaroslavskoho/square';
import { createCityMapUi, type CityMapUi } from '../ui/city-map';
import { createWaypointHud } from '../ui/waypoint-hud';
import { createCoordinates } from '../ui/coordinates';
import { isTextField } from '../ui/escape';
import { mountStatus, heading } from '../ui/player-status';
import { createPlaceInfo, type Interior } from '../ui/context-hud';
import { symbol } from '../ui/hud-symbol';
import type { Session } from './session';
import { AT_HOME, TOWN } from './town';
import {
  CORRIDOR_BOUNDS,
  corridorPlaces,
  corridorSettlement,
  inOkhtyrkaMap,
  mapRoadSpot,
} from './corridor-navigation';
import { corridorStreets } from './corridor-streets';
import { cityPose, travelTo } from './travel';

const CITY_NAME = TOWN.name;
const PLACE_CHECK_MS = 250;

export interface Panels {
  /** Builds the panels once the map is in memory. */
  open(): void;
  update(): void;
  openCoordinates(): void;
  hasCoordinates(): boolean;
  closeCoordinates(): void;
}

function interior(s: Session): Interior | null {
  if (!s.indoors) return null;
  for (const key of ['cathedral', 'school', 'lyceum', 'station', 'cinema'] as const)
    if (s.site === s[key]) return key;
  return 'intake';
}

function createPlaceName(s: Session): () => void {
  const element = document.createElement('div');
  element.id = 'bell-place';
  element.className = 'bell-place';
  const road = document.createElement('span');
  road.textContent = CITY_NAME;
  const bearing = document.createElement('b');
  element.append(symbol('place'), road, bearing);
  s.onDispose(mountStatus(element));
  const info = createPlaceInfo();
  s.onDispose(info.dispose);
  let checked = 0;
  return () => {
    info.update(interior(s));
    if (element.hidden !== s.localHud) element.hidden = s.localHud;
    if (element.hidden) return;
    const now = performance.now();
    if (now - checked < PLACE_CHECK_MS) return;
    checked = now;
    const pose = cityPose(s);
    if (!s.surface || !pose) return;
    s.streetLocator ??= createStreetLocator(s.surface);
    const { x, z } = pose;
    void corridorStreets.preload(x, z);
    const cityStreet = s.streetLocator.nearest(x, z);
    let name = (AT_HOME ? squareName(x, z) : null) ?? cityStreet ?? CITY_NAME;
    if (!inOkhtyrkaMap(x, z)) {
      const settlement = corridorSettlement(x, z);
      const street = cityStreet ?? corridorStreets.nearest(x, z);
      name = [settlement, street].filter(Boolean).join(' · ') || 'Поза населеним пунктом';
    }
    if (road.textContent !== name) {
      road.textContent = name;
      road.title = name;
    }
    const direction = heading(pose.yaw);
    if (bearing.textContent !== direction) bearing.textContent = direction;
  };
}

export function createPanels(s: Session, closeRadio: () => void): Panels {
  let map: CityMapUi | null = null;
  const waypoint = () =>
    s.race?.target() ?? s.exam?.target() ?? s.orders?.target() ?? map?.waypoint() ?? null;
  const getPose = () => cityPose(s);
  const getLook = () => s.scene.activeCamera?.getForwardRay().direction;
  const guide = s.params.mode === 'build' ? null : createWaypointHud(getPose, getLook);
  s.onDispose(() => guide?.dispose());
  let coordinates: ReturnType<typeof createCoordinates> | null = null;
  let updatePlace: (() => void) | null = null;
  let minimap: DriveHud | null = null;
  let minimapActive = false;
  const openMap = () => void (s.law?.detained() || map?.open());

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'KeyM' || event.repeat) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (s.law?.detained() || isTextField(event.target) || s.keyboardOwned('map')) return;
    event.preventDefault();
    map?.toggle();
  };
  addEventListener('keydown', onKeyDown);
  s.onDispose(() => removeEventListener('keydown', onKeyDown));

  return {
    open() {
      const source = s.worldSource!;
      updatePlace = createPlaceName(s);
      const places = extractCityPlaces(source.json, source.heroes);
      const existing = new Set(places.map(p => p.name));
      const remote = corridorPlaces.filter(p => !inOkhtyrkaMap(p.x, p.z) || !existing.has(p.name));
      const cityMap = createCityMapUi({
        canPin: !!guide,
        places,
        ...(AT_HOME && {
          corridor: { bounds: CORRIDOR_BOUNDS, places: remote },
          ...(s.params.mode !== 'build' && {
            snapPoint: (x, z) => mapRoadSpot(s.surface, x, z),
          }),
        }),
        editor: s.params.mode === 'build',
        bounds: readCityMapBounds(source.json, s.surface?.map),
        questPins: () => {
          const ball = s.kicks?.pin();
          const mark = ball && { ...ball, label: 'П’ять ударів', done: false, icon: '⚽' };
          const ring = s.arena?.pin();
          const bouts = ring && { ...ring, label: 'Арена героїв', done: false, icon: '🥊' };
          return [...(s.holiday?.pins() ?? []), ...(mark ? [mark] : []), ...(bouts ? [bouts] : [])];
        },
        leaving: () =>
          s.friends ? 'Вийти з кімнати?' : s.orders?.busy() ? 'Покинути замовлення?' : null,
        left: () => s.friends?.quit(),
        toggleParent: s.hudTop,
        getPose: () => {
          const pose = s.editor ? { ...s.editor.position(), yaw: 0 } : cityPose(s);
          return pose ? { x: pose.x, z: pose.z, yaw: pose.yaw } : null;
        },
        onTeleport({ x, z, yaw, place }) {
          s.stats?.deed('map');
          void travelTo(s, { x, z, yaw, place });
        },
        onOpenChange: open => {
          if (open) {
            coordinates?.close();
            closeRadio();
          }
          s.setKeyboardOwner('map', open);
        },
        onInputFocusChange: focused => s.setKeyboardOwner('map-input', focused),
      });
      map = cityMap;
      const position = createCoordinates({
        onOpen: closeRadio,
        getPose,
        onApply: ({ x, y, z, yaw, pitch }) =>
          void travelTo(s, { x, y, z, yaw, pitch, exactPose: true }),
        onInputFocusChange: focused => s.setKeyboardOwner('coordinates-input', focused),
      });
      coordinates = position;
      s.onDispose(() => {
        cityMap.dispose();
        position.dispose();
      });
      s.settings.update();
    },
    update() {
      coordinates?.update();
      map?.update();
      guide?.update(s.replays?.playing || s.site || s.watchingFootball ? null : waypoint());
      updatePlace?.();
      const drivingOrFlying = s.driveActive || s.heliActive || !s.walk;
      const pose =
        map && !s.localHud && !s.editor && !s.replays?.playing && drivingOrFlying
          ? cityPose(s)
          : null;
      if (pose && s.surface && !minimap) {
        minimap = createDriveHud(s.surface, {
          onOpenMap: openMap,
          waypoint,
          pursuit: () => s.law?.army() ?? null,
        });
        s.onDispose(minimap.dispose);
      }
      if (!minimap) return;
      if (minimapActive !== Boolean(pose)) {
        minimapActive = Boolean(pose);
        minimap.setActive(minimapActive);
      }
      if (pose) minimap.update(pose.x, pose.z, pose.yaw);
    },
    openCoordinates: () => coordinates?.open(),
    hasCoordinates: () => coordinates !== null,
    closeCoordinates: () => coordinates?.close(),
  };
}
