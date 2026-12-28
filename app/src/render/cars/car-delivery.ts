// The worker hands over bitmap ownership as each reply arrives. The car
// sheet takes ownership after the last batch has reached the GPU.
import type { PackedCar } from './car-pack';
import type { PictureArea } from './car-sheet';
import type { CarsReply, CarsRequest } from './car-worker';

export const PLATES = 'plates';
export const PANELS = 'panels';
export interface NamedPicture {
  id: string;
  picture: ImageBitmap;
  area?: PictureArea;
}

interface Load {
  car(model: PackedCar): void;
  finish(): void;
  onProblem(message: string): void;
}

export async function receiveCars(
  worker: Worker,
  request: () => Promise<CarsRequest>,
  signal: AbortSignal,
  load: Load,
) {
  const pictures: NamedPicture[] = [];
  let ended = false;
  let cancel: (() => void) | undefined;
  try {
    signal.throwIfAborted();
    return await new Promise<NamedPicture[]>((resolve, reject) => {
      cancel = () => reject(signal.reason);
      signal.addEventListener('abort', cancel, { once: true });
      worker.onerror = event => reject(new Error(event.message || 'the car worker stopped'));
      worker.onmessageerror = () => reject(new Error('unreadable car worker reply'));
      worker.onmessage = ({ data }: MessageEvent<CarsReply>) => {
        // terminate() cannot retract a reply already being dispatched. It
        // may still deliver pictures after all earlier ones were closed.
        if (ended || signal.aborted) {
          if ('picture' in data) data.picture?.close();
          if ('plates' in data) {
            data.plates.close();
            data.panels.close();
          }
          return;
        }
        try {
          if ('done' in data) {
            load.finish();
            resolve(pictures);
          } else if ('plates' in data) {
            pictures.push(
              { id: PLATES, picture: data.plates },
              { id: PANELS, picture: data.panels },
            );
          } else if ('error' in data) load.onProblem(`car ${data.id}: ${data.error}`);
          else {
            const { id, packed, picture, area } = data;
            if (picture) pictures.push({ id, picture, area });
            load.car(packed);
          }
        } catch (error) {
          reject(error);
        }
      };
      request()
        .then(order => {
          if (!ended && !signal.aborted) worker.postMessage(order);
        })
        .catch(reject);
    });
  } catch (error) {
    for (const { picture } of pictures) picture.close();
    throw error;
  } finally {
    ended = true;
    if (cancel) signal.removeEventListener('abort', cancel);
    worker.terminate();
  }
}
