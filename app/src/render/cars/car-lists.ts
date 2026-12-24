// The cars of the page renderer as everybody else sees them: lists of traffic and parked cars, and
// the bodies the player drives and leaves. Only data; car-layer.ts draws it.
import { CAR_FLOATS } from '../../traffic/car-instances';
import type { CarLibrary } from '../../traffic/car-library';
import type { CarBody, CarList, CarRenderer } from '../../traffic/car-renderer';

export interface CarLists extends CarRenderer {
  readonly lists: ReadonlySet<CarList>;
  readonly bodies: ReadonlySet<CarBody>;
}

export function createCarLists(): CarLists {
  const lists = new Set<CarList>();
  const bodies = new Set<CarBody>();
  return {
    lists,
    bodies,
    hollowBodies: true,
    open(library: CarLibrary, id, _name, capacity) {
      const spec = library.spec(id);
      if (!spec) return null;
      const list: CarList = {
        spec,
        model: { id, library, levels: [], lists: 1 },
        data: new Float32Array(Math.max(1, capacity) * CAR_FLOATS),
        count: 0,
        eye: { x: 0, y: 0, z: 0 },
      };
      lists.add(list);
      return list;
    },
    close: list => void lists.delete(list),
    addBody: body => void bodies.add(body),
    removeBody: body => void bodies.delete(body),
  };
}
