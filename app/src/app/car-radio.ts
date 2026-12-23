// The radio belongs to the car: it plays only while the player sits in one, and every car keeps
// the station and the on/off choice made in it.
import { createCityRadio, CUSTOM_STATION_ID } from '../audio/city-radio';
import { createCarRadioMemory, type RadioChoice } from '../audio/radio-store';
import { createCityRadioUi } from '../ui/city-radio';
import { isTextField } from '../ui/escape';
import type { Preferences } from '../ui/preferences';
import { createStationToast } from '../ui/station-toast';
import { START_CAR_KEY, type Session } from './session';

/** A blocked autoplay starts with the first of these. */
const GESTURES = ['pointerdown', 'keydown', 'touchend'] as const;

export interface CarRadio {
  /** The city is on screen: the radio may start to sound. */
  begin(): void;
  /** The player sat down in this car (null: got out). */
  setCar(key: string | null): void;
  setVolume(volume: number): void;
  readonly volume: number;
  /** Re-reads the settings that concern the radio. */
  applyPreferences(): void;
  closePanel(): void;
}

export function createCarRadio(
  s: Session,
  storage: Storage | null,
  preferences: () => Preferences,
  onPanelOpen: () => void,
): CarRadio {
  const radio = createCityRadio({ masterAudio: s.audio, storage });
  const memory = createCarRadioMemory(storage);
  // Before cars had a memory the choice was one for all: it now belongs to the start car.
  const choice = (): RadioChoice => {
    const { on, stationId, customUrl } = radio.getState();
    return { on, stationId, ...(stationId === CUSTOM_STATION_ID ? { customUrl } : {}) };
  };
  const inherited = memory.empty ? choice() : null;
  const toast = createStationToast();
  const ui = createCityRadioUi(radio, {
    toggleParent: s.hudTop,
    onInputFocusChange: focused => s.setKeyboardOwner('radio-input', focused),
    onOpen: onPanelOpen,
    isMasterMuted: () => s.audio.muted,
  });
  let car: string | null = null;
  let begun = false;
  /** The car whose radio is live now. */
  let live: string | null = null;
  let known = '';
  /** Station already announced since the radio came on. */
  let announced: string | null = null;

  const stopListening = radio.onChange(state => {
    if (!live) return;
    const next = choice();
    if (known !== '' && JSON.stringify(next) !== known) {
      memory.set(live, next);
      known = JSON.stringify(next);
    }
    if (!state.power) announced = null;
    else if (state.status === 'playing' && announced !== state.stationId) {
      announced = state.stationId;
      if (preferences().stationName && !s.audio.muted)
        toast.show(`${state.stationName} · ${state.frequency}`);
    }
  });

  const sync = (): void => {
    const next = begun && preferences().radio && !s.params.frozen ? car : null;
    ui.setVisible(next !== null);
    if (next === live) return;
    live = next;
    known = '';
    announced = null;
    if (next === null) {
      toast.hide();
      radio.suspend();
      return;
    }
    radio.tuneIn(memory.get(next) ?? (next === START_CAR_KEY ? inherited : null));
    known = JSON.stringify(choice());
  };

  const onGesture = (event: Event): void => {
    const state = radio.getState();
    // `on` but silent in a car: the browser blocked the start. The radio's own controls decide
    // for themselves, and Escape is not a gesture the browser accepts.
    if (!live || !state.on || state.status !== 'off') return;
    if (event.target instanceof Element && event.target.closest('.bell-radio')) return;
    if (event instanceof KeyboardEvent && /^(KeyR|Bracket.*|Escape)$/.test(event.code)) return;
    radio.autoStart();
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!live || isTextField(event.target) || s.keyboardOwned()) return;
    if (event.code === 'KeyR') radio.togglePower();
    else if (event.code === 'BracketLeft') radio.prevStation();
    else if (event.code === 'BracketRight') radio.nextStation();
  };
  for (const type of GESTURES) addEventListener(type, onGesture, { capture: true });
  addEventListener('keydown', onKeyDown);
  sync();

  s.onDispose(() => {
    for (const type of GESTURES) removeEventListener(type, onGesture, { capture: true });
    removeEventListener('keydown', onKeyDown);
    stopListening();
    ui.dispose();
    toast.dispose();
    radio.dispose();
  });

  return {
    begin() {
      begun = true;
      sync();
    },
    setCar(key) {
      car = key;
      sync();
    },
    setVolume: radio.setVolume,
    get volume() {
      return radio.getState().volume;
    },
    applyPreferences: sync,
    closePanel: ui.close,
  };
}
