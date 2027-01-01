import type { RoadTown } from '../app/town';
import { element } from './dashboard/controls';

/** The blue sign of a national road with the town it leads to. */
export function roadSign({ road, name }: RoadTown): HTMLElement {
  const sign = element('span', 'road-sign', name);
  sign.prepend(element('i', '', road));
  return sign;
}
