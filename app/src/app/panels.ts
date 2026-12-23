// The city's own panels, which need the loaded map: place name, map, radio, coordinates, and
// their keys (M, R, [ and ]).
import { createCityRadio } from '../audio/city-radio';
import { extractCityPlaces, readCityMapBounds } from '../drive/city-places';
import { createStreetLocator } from '../drive/street-locator';
import { createCityMapUi, type CityMapUi } from '../ui/city-map';
import { createCityRadioUi } from '../ui/city-radio';
import { createCoordinates } from '../ui/coordinates';
import type { Session } from './session';
import { cityPose, travelTo } from './travel';

const CITY_NAME = 'Охтирка';
const PLACE_CHECK_MS = 250;
/** Browsers hold audio until one of these. */
const GESTURES = ['pointerdown', 'keydown', 'touchend'] as const;

export interface Panels {
  /** Builds the panels once the map is in memory. */
  open(): void;
  update(): void;
  openMap(): void;
  openCoordinates(): void;
  hasCoordinates(): boolean;
}

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

function createPlaceName(s: Session): () => void {
  const element = document.createElement('div');
  element.id = 'bell-place';
  element.className = 'bell-place';
  element.textContent = CITY_NAME;
  document.body.append(element);
  document.body.classList.add('bell--place');
  s.onDispose(() => {
    element.remove();
    document.body.classList.remove('bell--place');
  });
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

function createRadio(s: Session) {
  const radio = createCityRadio({ masterAudio: s.audio });
  const ui = createCityRadioUi(radio, {
    toggleParent: s.hudTop,
    onInputFocusChange: focused => s.setKeyboardOwner('radio-input', focused),
    isMasterMuted: () => s.audio.muted,
  });
  const stop = (): void => {
    for (const type of GESTURES) window.removeEventListener(type, retry, { capture: true });
  };
  const retry = (): void => {
    radio.autoStart();
    stop();
  };
  if (!s.params.frozen) {
    for (const type of GESTURES) window.addEventListener(type, retry, { capture: true });
    radio.autoStart();
  }
  s.onDispose(() => {
    ui.dispose();
    stop();
    radio.dispose();
  });
  return { radio, ui };
}

export function createPanels(s: Session): Panels {
  let map: CityMapUi | null = null;
  let coordinates: ReturnType<typeof createCoordinates> | null = null;
  let updatePlace: (() => void) | null = null;

  const listenToKeys = (radio: ReturnType<typeof createRadio>['radio']): void => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (s.editor || isTextField(event.target) || s.keyboardOwned('map')) return;
      if (event.code === 'KeyM') {
        event.preventDefault();
        map?.toggle();
        return;
      }
      if (s.owns('map')) return;
      if (event.code === 'KeyR') radio.togglePower();
      else if (event.code === 'BracketLeft') radio.prevStation();
      else if (event.code === 'BracketRight') radio.nextStation();
    };
    addEventListener('keydown', onKeyDown);
    s.onDispose(() => removeEventListener('keydown', onKeyDown));
  };

  return {
    open() {
      const source = s.worldSource!;
      updatePlace = createPlaceName(s);
      const cityMap = createCityMapUi({
        places: extractCityPlaces(source.json, source.heroes),
        bounds: readCityMapBounds(source.json, s.surface?.map),
        toggleParent: s.hudTop,
        getPose: () => {
          const pose = cityPose(s);
          return pose ? { x: pose.x, z: pose.z, yaw: pose.yaw } : null;
        },
        onTeleport: ({ x, z, yaw }) => void travelTo(s, { x, z, yaw }),
        onOpenChange: open => {
          if (open) {
            coordinates?.close();
            radioUi.close();
          }
          s.setKeyboardOwner('map', open);
        },
        onInputFocusChange: focused => s.setKeyboardOwner('map-input', focused),
      });
      map = cityMap;
      const { radio, ui: radioUi } = createRadio(s);
      const position = createCoordinates({
        hideToggle: true,
        getPose: () => cityPose(s),
        onApply: ({ x, y, z, yaw, pitch }) =>
          void travelTo(s, { x, y, z, yaw, pitch, exactPose: true }),
        onInputFocusChange: focused => s.setKeyboardOwner('coordinates-input', focused),
      });
      coordinates = position;
      s.onDispose(() => {
        cityMap.dispose();
        position.dispose();
      });
      listenToKeys(radio);
      s.settings.update();
    },
    update() {
      coordinates?.update();
      map?.update();
      updatePlace?.();
    },
    openMap: () => map?.open(),
    openCoordinates: () => coordinates?.open(),
    hasCoordinates: () => coordinates !== null,
  };
}
