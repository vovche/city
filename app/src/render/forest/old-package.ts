// Plants of a map package from before `vegetation.bin`: the rows of `trees.json` and the yard
// trees, with the known faults of that data put right. Pure.
import { placeHash, type PlantRow } from './plants';
import { OLD_HEIGHT_M, SPECIES_NUMBER, type Species } from './species';

/** x, y, z, scale, old species, yaw */
export type OldRow = readonly number[];

/** What a tree stands for, which decides what may really grow there. */
type Site = 'town' | 'wood' | 'edge' | 'belt' | 'river' | 'yard' | 'region' | 'bush';

/**
 * Rows of `trees.json` in the order the generator wrote them. The edge of the woods, the field belts
 * and the far river are all spruces in the file; none of them is one.
 */
export interface TreeSites {
  readonly river: readonly [number, number];
  readonly edge: readonly [number, number];
  readonly belt: readonly [number, number];
  readonly wood: readonly [number, number];
  readonly region: number;
  /** Thickets of a slope, low crowns of the canopy map. */
  readonly bush?: readonly [number, number];
}
/** Maps from before the generator wrote the `sites` into the file itself. */
const LEDGERS: Readonly<Record<string, TreeSites>> = {
  'osm-okhtyrka-19bde3d952': {
    edge: [7060, 15223],
    wood: [15223, 75752],
    belt: [75752, 85286],
    river: [88721, 103916],
    region: 106342,
  },
  'osm-okhtyrka-57660c979c': {
    edge: [7073, 15282],
    wood: [15282, 78117],
    belt: [78117, 85313],
    river: [88764, 103951],
    region: 106384,
  },
};

/** The height of the crowns was never measured here; the generator doubled its spruces instead. */
const hasNoCanopyData = (x: number, z: number): boolean => z > 2446 || x < -3904 || z < -4474;

/** Kinds with their shares and least and greatest height, m. */
type Mix = readonly (readonly [Species, number, number, number])[];
const MIXES: Readonly<Record<Exclude<Site, 'town'>, Mix>> = {
  wood: [
    ['pine', 0.42, 9, 25],
    ['oak', 0.22, 7, 24],
    ['birch', 0.16, 7, 22],
    ['maple', 0.12, 6, 20],
    ['linden', 0.08, 6, 20],
  ],
  edge: [
    ['birch', 0.26, 5, 17],
    ['oak', 0.2, 5, 16],
    ['maple', 0.18, 4, 13],
    ['locust', 0.2, 5, 14],
    ['pine', 0.16, 6, 18],
  ],
  belt: [
    ['locust', 0.38, 5, 14],
    ['poplar', 0.22, 9, 20],
    ['maple', 0.24, 4, 12],
    ['oak', 0.16, 5, 14],
  ],
  river: [
    ['willow', 0.44, 5, 12],
    ['alder', 0.32, 6, 14],
    ['poplar', 0.06, 10, 17],
    ['willow_bush', 0.18, 2.2, 4.5],
  ],
  region: [
    ['pine', 0.45, 8, 20],
    ['oak', 0.35, 8, 20],
    ['birch', 0.2, 8, 18],
  ],
  bush: [
    ['shrub', 0.4, 1.3, 4.2],
    ['lilac', 0.22, 1.3, 3.8],
    ['willow_bush', 0.18, 1.5, 4],
    ['fruit', 0.2, 1.8, 4.2],
  ],
  yard: [
    ['fruit', 0.62, 3, 5.5],
    ['walnut', 0.13, 5.5, 9],
    ['birch', 0.07, 7, 12],
    ['spruce', 0.06, 5, 10],
    ['lilac', 0.12, 2.2, 3.6],
  ],
};

/** Broad trees of the town by the old kind: the file knows six names for everything. */
const TOWN: Readonly<Record<number, Mix>> = {
  0: [
    ['spruce', 0.62, 4, 17],
    ['blue_spruce', 0.26, 4, 13],
    ['thuja', 0.12, 2.5, 6],
  ],
  1: [
    ['chestnut', 0.34, 6, 16],
    ['maple', 0.28, 5, 15],
    ['oak', 0.2, 6, 18],
    ['locust', 0.18, 6, 15],
  ],
  2: [['poplar', 1, 8, 22]],
  3: [['birch', 1, 5, 17]],
  4: [
    ['linden', 0.75, 5, 16],
    ['chestnut', 0.25, 6, 15],
  ],
  5: [['willow', 1, 4, 13]],
};

/** Woods change their kind of tree over about this distance, m. */
const PATCH_M = 170;

/** Smooth number 0..1 over patches of a wood. */
function patch(x: number, z: number, salt: number): number {
  const u = x / PATCH_M;
  const v = z / PATCH_M;
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const smooth = (t: number): number => t * t * (3 - 2 * t);
  const [f, g] = [smooth(u - i), smooth(v - j)];
  const at = (a: number, b: number): number => placeHash(a * 13, b * 13, salt);
  const low = at(i, j) * (1 - f) + at(i + 1, j) * f;
  const high = at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f;
  return low * (1 - g) + high * g;
}

function pick(mix: Mix, r: number): Mix[number] {
  let sum = 0;
  for (const entry of mix) if (r < (sum += entry[1])) return entry;
  return mix[mix.length - 1]!;
}

const within = (i: number, [from, to]: readonly [number, number]): boolean => i >= from && i < to;

function siteOf(ledger: TreeSites | undefined, i: number, x: number, z: number): Site {
  if (Math.max(Math.abs(x), Math.abs(z)) > 4650 && !(ledger && within(i, ledger.river)))
    return 'region';
  if (!ledger) return 'town';
  if (within(i, ledger.river)) return 'river';
  if (ledger.bush && within(i, ledger.bush)) return 'bush';
  if (within(i, ledger.wood)) return 'wood';
  if (within(i, ledger.edge)) return 'edge';
  if (within(i, ledger.belt)) return 'belt';
  return i >= ledger.region ? 'region' : 'town';
}

/** In a wood most neighbours are of one kind; elsewhere every tree is thrown for itself. */
const throwFor = (site: Site, x: number, z: number): number =>
  site === 'wood' || site === 'region'
    ? Math.min(Math.max((patch(x, z, 5) - 0.5) * 1.9 + 0.5, 0), 0.999) * 0.75 +
      placeHash(x, z, 6) * 0.25
    : placeHash(x, z, 6);

function plantFrom(row: OldRow, site: Site, y: number): PlantRow {
  const [x, , z, scale, old] = row as readonly [number, number, number, number, number];
  let height = scale * (OLD_HEIGHT_M[old] ?? 11);
  if (old === 0 && site !== 'town' && site !== 'yard' && site !== 'region' && hasNoCanopyData(x, z))
    height /= 2;
  const mix = site === 'town' ? (TOWN[old] ?? TOWN[4]!) : MIXES[site];
  const [name, , least, most] = pick(mix, throwFor(site, x, z));
  // The size keeps its place between small and large when the kind is another one.
  if (site === 'yard') height = least + (most - least) * placeHash(x, z, 7);
  // A bush of the file is a young tree of its site.
  height = Math.min(Math.max(height, least), most * (0.9 + 0.1 * placeHash(x, z, 8)));
  const width = placeHash(x, z, 9);
  return {
    x,
    y,
    z,
    height,
    species: SPECIES_NUMBER[name],
    look: site === 'wood' ? (width < 0.3 ? 1 : 2) : width < 0.25 ? 0 : width < 0.75 ? 1 : 2,
  };
}

/** Every tree of these woods gets a younger one beside it, at this distance, m. */
const YOUNG_AT_M = [4.5, 7] as const;
const YOUNG_HEIGHT = [0.5, 0.85] as const;

export interface OldPackage {
  /** Name of the package, for the ledger of its faults. */
  world: string;
  /** What the file says about its rows; it wins over the ledger. */
  sites?: TreeSites | undefined;
  trees: readonly OldRow[];
  /** Trees the client plans around the houses, same shape. */
  yards: readonly OldRow[];
  groundAt(x: number, z: number): number;
  /** Where a road runs: nothing new may grow there. */
  onRoad(x: number, z: number): boolean;
  /** Yards of blocks have the trees of the town, not fruit trees. */
  atBlock(x: number, z: number): boolean;
}

export function plantsOfOldPackage(source: OldPackage): PlantRow[] {
  const ledger = source.sites ?? LEDGERS[source.world];
  const out: PlantRow[] = [];
  source.trees.forEach((row, i) => {
    const [x, , z] = row as readonly [number, number, number];
    const site = siteOf(ledger, i, x, z);
    const tree = plantFrom(row, site, source.groundAt(x, z));
    out.push(tree);
    if (site !== 'wood' && site !== 'edge') return;
    // The real woods are closed: 89 % of their ground lies under crowns, here a third.
    const turn = placeHash(x, z, 10) * Math.PI * 2;
    const far = YOUNG_AT_M[0] + (YOUNG_AT_M[1] - YOUNG_AT_M[0]) * placeHash(x, z, 11);
    const [nx, nz] = [x + Math.cos(turn) * far, z + Math.sin(turn) * far];
    if (source.onRoad(nx, nz)) return;
    const young = plantFrom([nx, 0, nz, row[3]!, row[4]!, 0], site, source.groundAt(nx, nz));
    const share = YOUNG_HEIGHT[0] + (YOUNG_HEIGHT[1] - YOUNG_HEIGHT[0]) * placeHash(x, z, 12);
    out.push({ ...young, height: Math.max(tree.height * share, 3) });
  });
  for (const row of source.yards) {
    const [x, , z] = row as readonly [number, number, number];
    out.push(plantFrom(row, source.atBlock(x, z) ? 'town' : 'yard', source.groundAt(x, z)));
  }
  return out;
}
