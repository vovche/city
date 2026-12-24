// Joins the cars to the pages of the town (render/cars): traffic, parked cars, the player's garage.
import { createPageCars, type PageCars } from '../render/cars/page-cars';
import type { PageCity } from './page-city';
import type { Session } from './session';

const carsOf = new WeakMap<Session, PageCars>();

export function addPageCars(s: Session, { renderer }: PageCity): void {
  // `?cars=meshes` keeps the cars of Babylon, for comparisons.
  if (new URLSearchParams(location.search).get('cars') === 'meshes') return;
  const cars = createPageCars({
    scene: s.scene,
    context: renderer.context,
    quality: s.quality.get(),
    refreshSun: renderer.refreshSun,
    onProblem: message => console.warn(message),
  });
  carsOf.set(s, cars);
  renderer.add(cars.layer);
}

/** The cars drawn with the pages; undefined on the classic path. */
export const pageCars = (s: Session): PageCars | undefined => carsOf.get(s);
