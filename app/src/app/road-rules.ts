// The zebras and traffic lights of the shown town, built once from its streets.
import { createRoadRules, type RoadRules } from '../traffic/road-rules';
import type { Session } from './session';

const built = new WeakMap<object, RoadRules>();

export function roadRules(s: Session): RoadRules {
  const surface = s.surface!;
  let rules = built.get(surface);
  if (!rules) built.set(surface, (rules = createRoadRules(surface.roads)));
  return rules;
}
