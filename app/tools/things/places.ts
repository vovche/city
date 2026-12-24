// Things that belong to a place and not to a street: yards of blocks, the market, the station, the
// fields, the river.
import { GROUND_KIND } from '../../src/render/city/ground-kinds';
import { chance } from '../../src/render/city/ground-map/plan-math';
import { OPEN_LAND, SHORE, SOFT, SOFT_OR_PAVED, yawTowards, type Kinds, type Site } from './site';

export interface Ground {
  kind: string;
  points: number[];
}
/** Corners x, z of the four, foot and top. */
export type HouseRow = readonly number[];

/** Blocks of flats: this high and this long, m. */
const BLOCK_HIGH_M = 11;
const BLOCK_LONG_M = 22;

/** Does the paving end within two steps behind a thing that stands here? */
function hasBack({ town }: Site, x: number, z: number, yaw: number): boolean {
  if (SOFT.has(town.kindAt(x, z))) return true;
  return [1, 1.5, 2, 2.5].some(d => {
    const [bx, bz] = [x + Math.sin(yaw) * d, z + Math.cos(yaw) * d];
    return SOFT.has(town.kindAt(bx, bz)) || town.isTaken(bx, bz);
  });
}

/** Tries places around a point, spiralling outwards, until one takes the thing. */
function putNear(
  site: Site,
  name: string,
  [x, z]: readonly [number, number],
  {
    from = 0,
    reach,
    yaw,
    kinds,
    seed,
  }: { from?: number; reach: number; yaw: number | 'middle'; kinds: Kinds; seed: number },
): boolean {
  const tries = 160;
  for (let i = 0; i < tries; i++) {
    const far = from + (reach - from) * Math.sqrt((i + 0.5) / tries);
    const turn = i * 2.4 + seed * 6.28;
    const [px, pz] = [x + Math.cos(turn) * far, z + Math.sin(turn) * far];
    const turned = yaw === 'middle' ? yawTowards(x - px, z - pz) : yaw;
    // On a square things line the edge: grass or a wall is behind them, room in front.
    if (kinds === SOFT_OR_PAVED && !hasBack(site, px, pz, turned)) continue;
    if (site.put(name, px, pz, turned, kinds)) return true;
  }
  return false;
}

export function furnishBlocks(site: Site, houses: readonly HouseRow[]): void {
  houses.forEach((row, id) => {
    const [ax, az, bx, bz, cx, cz, , , foot, top] = row as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const long = Math.hypot(bx - ax, bz - az);
    const short = Math.hypot(cx - bx, cz - bz);
    if (top - foot < BLOCK_HIGH_M || Math.max(long, short) < BLOCK_LONG_M) return;
    const [ux, uz] =
      long > short ? [(bx - ax) / long, (bz - az) / long] : [(cx - bx) / short, (cz - bz) / short];
    const [halfLong, halfShort] = [Math.max(long, short) / 2, Math.min(long, short) / 2];
    const middle = [(ax + cx) / 2, (az + cz) / 2] as const;
    // Bins stand where the lorry gets to them: their front looks at asphalt.
    if (!site.isNear(/bin_shelter/, ...middle, 110)) {
      const angles = [
        yawTowards(-uz, ux),
        yawTowards(uz, -ux),
        yawTowards(ux, uz),
        yawTowards(-ux, -uz),
      ];
      search: for (let far = halfShort + 9; far < halfLong + 40; far += 1.5)
        for (let k = 0; k < 24; k++) {
          const turn = k * 2.4 + id;
          const [x, z] = [middle[0] + Math.cos(turn) * far, middle[1] + Math.sin(turn) * far];
          for (const yaw of angles) {
            const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
            const ahead = [2.6, 3.4, 4.2].map(d => site.town.kindAt(x + fx * d, z + fz * d));
            if (!ahead.some(kind => kind === GROUND_KIND.asphalt || kind === GROUND_KIND.track))
              continue;
            if (site.put('bin_shelter', x, z, yaw, SOFT, 0.2)) break search;
          }
        }
    }
    const side = chance(id, 3) < 0.5 ? 1 : -1;
    const yaw = yawTowards(-uz * side, ux * side);
    if (!site.isNear(/transformer/, ...middle, 170))
      putNear(site, 'transformer_box', middle, {
        from: halfShort + 6,
        reach: halfLong + 25,
        yaw,
        kinds: SOFT,
        seed: chance(id, 4),
      });
    if (!site.isNear(/tennis/, ...middle, 160))
      putNear(site, chance(id, 6) < 0.5 ? 'tennis_table' : 'pullup_bars', middle, {
        from: halfShort + 14,
        reach: halfLong + 30,
        yaw,
        kinds: SOFT,
        seed: chance(id, 7),
      });
    // Tenants plant what they like under their windows.
    for (const [n, name] of ['swan_bed', 'flower_bed', 'flower_bed', 'notice_board'].entries())
      for (const face of [1, -1]) {
        if (chance(id, 10 + n * 2 + face) > 0.55) continue;
        const s = (chance(id, 30 + n * 2 + face) * 2 - 1) * (halfLong - 2);
        const look = yawTowards(-uz * face, ux * face);
        [1.3, 2.2, 3.2, 4.4].some(out => {
          const b = (halfShort + out) * face;
          return site.putRare(
            name,
            middle[0] + ux * s - uz * b,
            middle[1] + uz * s + ux * b,
            look,
            SOFT,
            0.1,
          );
        });
      }
  });
}

/** Squares where people wait and meet: middle, reach, what stands there. */
const SQUARES: readonly {
  at: readonly [number, number];
  from: number;
  reach: number;
  names: string;
}[] = [
  {
    at: [554, 339],
    from: 20,
    reach: 75,
    names:
      'kvass_barrel kiosk_b cafe_table cafe_table cafe_table bench_c bench_c bench_c bench_c planter planter planter bin_c bin_c bicycle_rack notice_board flower_bed_round flower_bed_round',
  },
  {
    at: [2103, -651],
    from: 10,
    reach: 48,
    names:
      'kiosk_b kiosk_a bench_c bench_c bench_c bench_c bench_c bin_c bin_c planter planter bicycle_rack cafe_table',
  },
  {
    at: [848, 1226],
    from: 6,
    reach: 45,
    names: 'kiosk_a kiosk_b bench_c bench_c bench_c bin_a bin_a notice_board bicycle_rack',
  },
  {
    at: [250, 1251],
    from: 18,
    reach: 60,
    names: 'bench_c bench_c bench_a planter planter bin_c kiosk_b cafe_table flower_bed_round',
  },
];
const MARKET =
  'kiosk_a kiosk_b kiosk_a kiosk_a kiosk_b kiosk_a kiosk_b kiosk_a kvass_barrel cafe_table cafe_table bin_a bin_a bench_a bench_a bicycle_rack notice_board bin_b bin_b';
const PLAYGROUND =
  'swing slide sandbox carousel climbing_arch seesaw bench_a bench_a bin_a climbing_wall';

const middleOf = (points: readonly number[]): [number, number] => {
  let [x, z] = [0, 0];
  for (let i = 0; i < points.length; i += 2) [x, z] = [x + points[i]!, z + points[i + 1]!];
  return [(x * 2) / points.length, (z * 2) / points.length];
};

export function furnishPlaces(site: Site, grounds: readonly Ground[]): void {
  SQUARES.forEach(({ at, from, reach, names }, n) =>
    names.split(' ').forEach((name, i) =>
      putNear(site, name, at, {
        from,
        reach,
        yaw: 'middle',
        kinds: SOFT_OR_PAVED,
        seed: chance(n, i),
      }),
    ),
  );
  grounds.forEach(({ kind, points }, id) => {
    const middle = middleOf(points);
    const reach = Math.max(...points.map((v, i) => Math.abs(v - middle[i % 2]!)));
    const spread = (names: string, count: number, kinds: Kinds, yaw?: number) =>
      names
        .split(' ')
        .slice(0, count)
        .forEach((name, i) =>
          putNear(site, name, middle, {
            reach: reach * 0.9,
            yaw: yaw ?? 'middle',
            kinds,
            seed: chance(id, i),
          }),
        );
    if (kind === 'market') spread(MARKET, 99, SOFT_OR_PAVED);
    if (kind === 'playground') spread(PLAYGROUND, 9, SOFT);
    if (kind === 'kindergarten')
      spread(`${PLAYGROUND} sandbox arbour flower_bed swan_bed`, 14, SOFT);
    if (kind === 'school')
      spread(
        'pullup_bars climbing_wall tennis_table bicycle_rack bench_a bench_a flower_bed_round',
        7,
        SOFT,
      );
    if (kind === 'garages') {
      const [ax, az, bx, bz] = points as [number, number, number, number];
      spread('garage_box garage_box garage_box', 3, SOFT, yawTowards(bx - ax, bz - az));
    }
    if (kind === 'farmyard') {
      spread('haystack haystack', 2, OPEN_LAND);
      if (chance(id, 1) < 0.5) spread('water_tower', 1, OPEN_LAND);
    }
  });
  // Masts of the telephone at three edges of the town.
  for (const at of [
    [1050, 620],
    [-1500, -420],
    [2350, -1250],
    [-700, 2300],
  ] as const)
    putNear(site, 'phone_mast', at, { reach: 160, yaw: 0, kinds: OPEN_LAND, seed: 0.3 });
}

const LAND_STEP_M = 45;
const TOWN_M = 4600;
const BALE_FIELDS = 34;
const BOATS = 22;

/** Bales in the fields along the roads, boats on the bank. */
export function furnishLand(
  site: Site,
  axes: readonly (readonly (readonly [number, number])[])[],
): void {
  let fields = 0;
  axes.forEach((axis, id) => {
    for (let i = 1; i < axis.length && fields < BALE_FIELDS; i++) {
      const [x0, z0] = axis[i - 1]!;
      const [x1, z1] = axis[i]!;
      const length = Math.hypot(x1 - x0, z1 - z0) || 1;
      const side = chance(id, i) < 0.5 ? 1 : -1;
      const off = 55 + 60 * chance(id, i + 99);
      const [x, z] = [
        (x0 + x1) / 2 - ((z1 - z0) / length) * side * off,
        (z0 + z1) / 2 + ((x1 - x0) / length) * side * off,
      ];
      if (
        Math.max(Math.abs(x), Math.abs(z)) > TOWN_M * 1.6 ||
        site.town.kindAt(x, z) !== GROUND_KIND.field
      )
        continue;
      if (site.isNear(/hay_bale/, x, z, 420)) continue;
      let stood = 0;
      const turn = chance(id, i + 7) * 3;
      for (let k = 0; k < 20; k++) {
        const [u, v] = [
          ((k % 5) - 2) * 17 + 7 * (chance(k, id) - 0.5),
          (Math.floor(k / 5) - 1.5) * 19 + 8 * (chance(k, id + 1) - 0.5),
        ];
        const [px, pz] = [
          x + Math.cos(turn) * u - Math.sin(turn) * v,
          z + Math.sin(turn) * u + Math.cos(turn) * v,
        ];
        if (
          chance(k, id + 2) < 0.75 &&
          site.put('hay_bale', px, pz, turn + chance(k, id + 3), OPEN_LAND)
        )
          stood++;
      }
      if (stood) fields++;
    }
  });
  let boats = 0;
  for (let x = -TOWN_M; x < TOWN_M && boats < BOATS; x += LAND_STEP_M)
    for (let z = -TOWN_M; z < TOWN_M && boats < BOATS; z += LAND_STEP_M / 3) {
      if (site.town.kindAt(x, z) !== GROUND_KIND.bank || site.isNear(/boat/, x, z, 260)) continue;
      const yaw = chance(Math.round(x), Math.round(z)) * 6;
      if ([0, 0.5, 1, 1.5].some(turn => site.put('boat', x, z, yaw + turn, SHORE, 0))) boats++;
    }
}
