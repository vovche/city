// Starts the big city files beside each other, before the step that needs each of them. Only the
// downloads move: every file is still applied by the same step, in the same order.
import { loadDriveData } from '../drive/drive-data';
import { preloadCityHeightfield } from '../render/city-heightfield';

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
