// The city's own panels, which need the loaded map: place name, map (M) and coordinates.
import { extractCityPlaces, readCityMapBounds } from '../drive/city-places';
import { createStreetLocator } from '../drive/street-locator';
import { createCityMapUi, type CityMapUi } from '../ui/city-map';
import { createWaypointHud } from '../ui/waypoint-hud';
import { createCoordinates } from '../ui/coordinates';
import { isTextField } from '../ui/escape';
import { mountHud, unmountHud } from '../ui/hud-regions';
import type { Session } from './session';
import { cityPose, travelTo } from './travel';

const CITY_NAME = 'Охтирка';
const PLACE_CHECK_MS = 250;

export interface Panels {
  /** Builds the panels once the map is in memory. */
  open(): void;
  update(): void;
  openMap(): void;
  waypoint: CityMapUi['waypoint'];
  openCoordinates(): void;
  hasCoordinates(): boolean;
  closeCoordinates(): void;
}

function createPlaceName(s: Session): () => void {
  const element = document.createElement('div');
  element.id = 'bell-place';
  element.className = 'bell-place';
  element.textContent = CITY_NAME;
  mountHud(element, 'top-left');
  s.onDispose(() => unmountHud(element));
  let checked = 0;
  return () => {
    const now = performance.now();
    if (now - checked < PLACE_CHECK_MS) return;
    checked = now;
    const pose = cityPose(s);
    if (!s.surface || !pose) return;
    s.streetLocator ??= createStreetLocator(s.surface);
    const name = s.streetLocator.nearest(pose.x, pose.z) ?? CITY_NAME;
    if (element.textContent !== name) element.textContent = name;
  };
}

export function createPanels(s: Session, closeRadio: () => void): Panels {
  let map: CityMapUi | null = null;
  const waypoint = () => map?.waypoint() ?? null;
  const getPose = () => cityPose(s);
  const getLook = () => s.scene.activeCamera?.getForwardRay().direction;
  const guide = s.params.mode === 'build' ? null : createWaypointHud(getPose, getLook);
  s.onDispose(() => guide?.dispose());
  let coordinates: ReturnType<typeof createCoordinates> | null = null;
  let updatePlace: (() => void) | null = null;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'KeyM' || event.repeat) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (s.editor || s.law?.detained() || isTextField(event.target) || s.keyboardOwned('map'))
      return;
    event.preventDefault();
    map?.toggle();
  };
  addEventListener('keydown', onKeyDown);
  s.onDispose(() => removeEventListener('keydown', onKeyDown));

  return {
    open() {
      const source = s.worldSource!;
      updatePlace = createPlaceName(s);
      const cityMap = createCityMapUi({
        canPin: !!guide,
        places: extractCityPlaces(source.json, source.heroes),
        bounds: readCityMapBounds(source.json, s.surface?.map),
        questPins: () => s.holiday?.pins() ?? [],
        toggleParent: s.hudTop,
        getPose: () => {
          const pose = s.editor ? { ...s.editor.position(), yaw: 0 } : cityPose(s);
          return pose ? { x: pose.x, z: pose.z, yaw: pose.yaw } : null;
        },
        onTeleport({ x, z, yaw }) {
          s.stats?.deed('map');
          void travelTo(s, { x, z, yaw });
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
      guide?.update(s.replays?.playing || s.site ? null : waypoint());
      updatePlace?.();
    },
    waypoint,
    openMap: () => void (s.law?.detained() || map?.open()),
    openCoordinates: () => coordinates?.open(),
    hasCoordinates: () => coordinates !== null,
    closeCoordinates: () => coordinates?.close(),
  };
}
