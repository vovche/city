// The cashier, the woman at the snack bar and a few grown-up viewers in the hall.
import type { Scene } from '@babylonjs/core/scene';
import { createFigures, type Cast } from '../police/figures';
import { floorAt, SEATS, SNACKS, TAKEN, TICKETS, toWorld, yawOf } from './plan';

export async function createPeople(scene: Scene) {
  const cast: Cast[] = [
    { officer: false, woman: true, seed: 5 },
    { officer: false, woman: true, seed: 1 },
    ...TAKEN.map((_, i) => ({ officer: false, woman: i % 2 === 0, seed: i + 2 })),
  ];
  const figures = await createFigures(scene, cast, { name: 'cinema', toWorld, yawOf });
  const [cashier, seller, ...viewers] = figures.list;
  for (const [figure, counter] of [
    [cashier!, TICKETS],
    [seller!, SNACKS],
  ] as const) {
    Object.assign(figure, { u: (counter.u0 + counter.u1) / 2 + 0.4, v: counter.v1 + 0.6 });
    figure.face(0, -1);
  }
  viewers.forEach((figure, i) => {
    const seat = SEATS[TAKEN[i]!]!;
    Object.assign(figure, { u: seat.u, v: seat.v, lift: floorAt(seat.v), clip: 'sit_bench' });
    figure.face(0, 1);
  });
  return figures;
}
