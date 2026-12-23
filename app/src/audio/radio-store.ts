// What the car radio remembers: the shared volume and own stream, and the choice made in each car.
import { parseCustomRadioUrl } from './radio-stations';
import type { StorageLike } from './settings';

export const CITY_RADIO_STORAGE_KEY = 'bell-city-radio-v1';
export const CAR_RADIO_STORAGE_KEY = 'bell-car-radio-v1';
export const DEFAULT_RADIO_VOLUME = 0.45;
/** Cars remembered; the ones not touched for the longest time go first. */
const MAX_CARS = 200;

export interface PersistedRadio {
  stationId?: string;
  power: boolean;
  volume: number;
  customUrl: string;
}

export const clampRadioVolume = (v: number): number =>
  Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : DEFAULT_RADIO_VOLUME;

function readObject(storage: StorageLike | null, key: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(storage?.getItem(key) ?? '{}') as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
      return parsed as Record<string, unknown>;
  } catch {
    // Corrupt or private storage: nothing is remembered.
  }
  return {};
}

function write(storage: StorageLike | null, key: string, value: unknown): void {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable (private browsing / quota).
  }
}

export function loadRadio(storage: StorageLike | null): PersistedRadio {
  const saved = readObject(storage, CITY_RADIO_STORAGE_KEY);
  return {
    ...(typeof saved.stationId === 'string' ? { stationId: saved.stationId } : {}),
    power: saved.power !== false,
    volume:
      typeof saved.volume === 'number' ? clampRadioVolume(saved.volume) : DEFAULT_RADIO_VOLUME,
    customUrl:
      typeof saved.customUrl === 'string' ? (parseCustomRadioUrl(saved.customUrl) ?? '') : '',
  };
}

export function saveRadio(storage: StorageLike | null, radio: PersistedRadio): void {
  write(storage, CITY_RADIO_STORAGE_KEY, radio);
}

/** What the player set in one car. */
export interface RadioChoice {
  on: boolean;
  stationId: string;
  /** The own stream, when that is the station. */
  customUrl?: string;
}

export interface CarRadioMemory {
  /** No choice was ever made in any car. */
  readonly empty: boolean;
  /** null: the player never touched the radio of this car. */
  get(car: string): RadioChoice | null;
  set(car: string, choice: RadioChoice): void;
}

export function createCarRadioMemory(storage: StorageLike | null): CarRadioMemory {
  // A Map keeps the order of writing, which is the order of forgetting.
  const cars = new Map<string, RadioChoice>();
  for (const [car, value] of Object.entries(readObject(storage, CAR_RADIO_STORAGE_KEY))) {
    const { on, stationId, customUrl } = (value ?? {}) as Partial<RadioChoice>;
    if (typeof on !== 'boolean' || typeof stationId !== 'string') continue;
    cars.set(car, {
      on,
      stationId,
      ...(typeof customUrl === 'string' ? { customUrl } : {}),
    });
  }
  return {
    get empty() {
      return cars.size === 0;
    },
    get: car => cars.get(car) ?? null,
    set(car, choice) {
      cars.delete(car);
      cars.set(car, choice);
      for (const oldest of cars.keys()) {
        if (cars.size <= MAX_CARS) break;
        cars.delete(oldest);
      }
      write(storage, CAR_RADIO_STORAGE_KEY, Object.fromEntries(cars));
    },
  };
}
