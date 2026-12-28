// Hangs the photographed sky of the chosen hour over the town as pages.
import { createSkyPicture, type SkyPicture } from '../render/light/sky-picture';
import { SKY_HOURS } from '../render/light/sky-model';
import type { PageCity } from './page-city';
import type { Session } from './session';

export function startSkyPicture(
  { params: { time }, graphicsLost }: Session,
  { renderer }: PageCity,
): SkyPicture {
  const picture = createSkyPicture({
    context: renderer.context,
    graphicsLost: graphicsLost.signal,
    hour: SKY_HOURS[time],
    name: time,
    phone: renderer.context.lean,
    show: texture => renderer.setMap('uSkyMap', texture),
    onProblem: message => console.warn(message),
  });
  renderer.add(picture);
  return picture;
}
