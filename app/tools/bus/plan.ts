// The stops and routes of the town: what tools/bus/routes.ts builds routes.json from.
import type { BusKind, SettlementKind } from '../../src/bus/types';

export interface StopPlan {
  name: string;
  settlement: string;
  settlementKind: SettlementKind;
  /** A point by the road, local metres. */
  at: readonly [number, number];
  /** False where the map already has a shelter: OSM stops and the huts of the raised road. */
  shelter: boolean;
}

export interface RoutePlan {
  number: string;
  kind: BusKind;
  name: string;
  fare: number;
  stops: readonly string[];
}

const town = { settlement: 'Охтирка', settlementKind: 'district' } as const;
const village = (settlement: string) => ({ settlement, settlementKind: 'village' }) as const;

export const STOPS: Record<string, StopPlan> = {
  // The OSM stop node by the bus station.
  station: { ...town, name: 'Автостанція', at: [707, 1092], shelter: false },
  centre: { ...town, name: 'Центр', at: [574, 355], shelter: true },
  rail: { ...town, name: 'Залізничний вокзал', at: [2069, -607], shelter: true },
  // Huts of map/sources/embankments/r46-kharkiv.json.
  verbove: { ...village('Вербове'), name: 'Вербове, поворот', at: [7683.1, 1567], shelter: false },
  vysokeTurn: {
    ...village('Високе'),
    name: 'Високе, поворот',
    at: [10292.8, 1407.6],
    shelter: false,
  },
  vysoke: { ...village('Високе'), name: 'Високе, школа', at: [10609, 3175], shelter: true },
  kudriave: { ...village('Кудряве'), name: 'Кудряве', at: [13689, 4930], shelter: true },
  chern: { ...village('Чернеччина'), name: 'Чернеччина', at: [-5488, 359], shelter: true },
  buimer: { ...village('Буймерівка'), name: 'Буймерівка', at: [-5699, 3442], shelter: true },
};

export const ROUTES: readonly RoutePlan[] = [
  {
    number: '1',
    kind: 'city',
    name: 'Автостанція — Центр — Вокзал',
    fare: 10,
    stops: ['station', 'centre', 'rail'],
  },
  {
    number: '101',
    kind: 'intercity',
    name: 'Охтирка — Високе — Кудряве',
    fare: 40,
    stops: ['station', 'verbove', 'vysokeTurn', 'vysoke', 'kudriave'],
  },
  {
    number: '102',
    kind: 'intercity',
    name: 'Охтирка — Чернеччина',
    fare: 20,
    stops: ['station', 'chern'],
  },
  {
    number: '103',
    kind: 'intercity',
    name: 'Охтирка — Буймерівка',
    fare: 25,
    stops: ['station', 'buimer'],
  },
];
