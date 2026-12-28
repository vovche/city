import { describe, expect, test } from 'bun:test';
import {
  CORRIDOR_BOUNDS,
  corridorLanding,
  corridorPlaces,
  corridorRoutes,
  corridorSettlement,
  insideCorridorPlace,
  mapRoadSpot,
} from '../../src/app/corridor-navigation';
import { planSigns } from '../../src/app/corridor-signs';
import { createCorridorStreets } from '../../src/app/corridor-streets';

describe('intercity navigation', () => {
  test('landings to the Рублівка settlements reach their roads inside the settlement', () => {
    for (const name of ['Велика Рублівка', 'Мала Рублівка']) {
      const place = corridorPlaces.find(place => place.name === name)!;
      expect(corridorRoutes.poltava!.nearest(place.x, place.z).distance).toBeGreaterThan(1000);
      const landing = corridorLanding(place)!;
      expect(landing.corridor).toBe('poltava');
      expect(landing.distance).toBeLessThan(place.radius);
      expect(corridorSettlement(landing.x, landing.z)).toBe(name);
    }
  });

  test('street names resolve in surveyed cities and towns', async () => {
    const streets = createCorridorStreets();
    for (const [name, street] of [
      ['Полтава', 'вулиця Соборності'],
      ['Суми', 'Покровська площа'],
      ['Тростянець', 'Благовіщенська вулиця'],
    ] as const) {
      const place = corridorPlaces.find(place => place.name === name)!;
      const landing = corridorLanding(place)!;
      await streets.preload(landing.x, landing.z);
      expect(streets.nearest(landing.x, landing.z)).toBe(street);
    }
  });

  test('Sumy suppresses its own destination within the real boundary', () => {
    const sumy = corridorPlaces.find(place => place.name === 'Суми')!;
    const x = -1438.864,
      z = -63781.248;
    expect(Math.hypot(x - sumy.x, z - sumy.z)).toBeGreaterThan(5000);
    expect(insideCorridorPlace(sumy, x, z)).toBe(true);
    expect(insideCorridorPlace(sumy, 3000, -60500)).toBe(false);
    const signs = planSigns('sumy', sumy.name);
    const towardsSumy = signs.filter(
      sign => sign.kind === 'direction' && sign.text.includes('Суми'),
    );
    expect(towardsSumy.length).toBeGreaterThan(0);
    for (const sign of towardsSumy) expect(insideCorridorPlace(sumy, sign.x, sign.z)).toBe(false);
    expect(signs.some(sign => sign.text.includes('Охтирка') && sign.kind === 'direction')).toBe(
      true,
    );
  });

  test('the overview contains both routes and their destination markers', () => {
    const { x0, z0, size } = CORRIDOR_BOUNDS;
    for (const [name, corridor] of [
      ['Полтава', 'poltava'],
      ['Суми', 'sumy'],
    ] as const) {
      const place = corridorPlaces.find(place => place.name === name)!;
      const landing = corridorLanding(place)!;
      expect(landing.corridor).toBe(corridor);
      expect(corridorSettlement(landing.x, landing.z)).toBe(name);
      for (const { x, z } of [...corridorRoutes[corridor]!.segments, place, landing]) {
        expect(x).toBeWithin(x0, x0 + size);
        expect(z).toBeWithin(z0, z0 + size);
      }
    }
  });
});

describe('custom map pins', () => {
  test('snaps to the nearest driveable segment, not a vertex or a footpath', () => {
    const spot = mapRoadSpot(
      {
        roads: [
          [
            'residential',
            [
              [0, 0],
              [400, 0],
            ],
          ],
          [
            'pedestrian',
            [
              [0, 60],
              [400, 60],
            ],
          ],
        ],
        regionRoads: [
          [
            'secondary',
            [
              [0, 80],
              [400, 80],
            ],
          ],
        ],
      },
      190,
      60,
    );
    expect(spot).toEqual({ x: 190, z: 80, yaw: -Math.PI / 2 });
  });

  test('includes exactly 100 metres but never extends a road into a field', () => {
    const street: [string, number[][]] = [
      'primary',
      [
        [-250, 0],
        [0, 0],
      ],
    ];
    expect(mapRoadSpot({ roads: [street] }, 60, 80)).toMatchObject({ x: 0, z: 0 });
    expect(mapRoadSpot({ roads: [street] }, 60, 80.01)).toBeNull();
    expect(mapRoadSpot({ roads: [['pedestrian', street[1]]] }, 0, 0)).toBeNull();
    expect(mapRoadSpot(null, 0, 0)).toBeNull();
  });

  test('also snaps along the intercity route outside the loaded town', () => {
    const { x, z } = corridorRoutes.sumy!.at(42000);
    const spot = mapRoadSpot(null, x + 15, z);
    expect(spot).not.toBeNull();
    expect(Math.hypot(spot!.x - x - 15, spot!.z - z)).toBeLessThanOrEqual(15.01);
  });
});
