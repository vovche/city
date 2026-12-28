// Starts the big city files beside each other. Every file is still applied by the same step.
import { loadDriveData } from '../drive/drive-data';
import { loadWaterBed, type WaterBed } from '../drive/water-bed';
import { preloadCityHeightfield } from '../render/city-heightfield';

type MapSession = { cityRoot: string };
const beds = new WeakMap<MapSession, Promise<WaterBed | null>>();

/** Start reading the depths once the session knows its map, alongside the first tiles. */
export function cityWaterBed(session: MapSession): Promise<WaterBed | null> {
  const started = beds.get(session);
  if (started) return started;
  const bed = loadWaterBed(session.cityRoot + '/water-bed.bin');
  beds.set(session, bed);
  return bed;
}

/** Files on their way, one use each: the bytes are not kept after their reader took them. */
const early = new Map<string, Promise<Blob | null>>();

async function download(url: string): Promise<Blob | null> {
  try {
    const response = await fetch(url);
    // Read to the end now: the browser pauses a download whose body nobody reads.
    return response.ok ? await response.blob() : null;
  } catch {
    return null;
  }
}

/** Safe to call again: a file that is already on its way is not requested twice. */
export function startCityDownloads(cityRoot: string, { trees }: { trees: boolean }): void {
  preloadCityHeightfield(cityRoot + '/heightfield.json');
  // A failure is reported by the step that needs the file; that step also tries again.
  loadDriveData(cityRoot + '/drive.json').catch(() => undefined);
  const url = cityRoot + '/trees.json';
  if (trees && !early.has(url)) early.set(url, download(url));
}

/** The early copy of a JSON file, once; null when there is none or it cannot be used. */
export async function takeEarlyJson(url: string): Promise<unknown> {
  const started = early.get(url);
  early.delete(url);
  const file = await started;
  if (!file) return null;
  try {
    return await new Response(file).json();
  } catch {
    return null;
  }
}
