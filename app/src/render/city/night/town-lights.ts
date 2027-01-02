// All lights of the loaded town: what shines, how bright, in which colour. Pure.
import { DISC_FLOATS } from '../../light/lamp-map';
import { SODIUM, WHITE } from '../../light/lamp-glsl';
import { LIGHT_KIND, type LightKind, type LightSite } from './light-sites';

/** How a kind of light shines on the ground. */
interface Pool {
  /** Reach, m, and light right below against that of a street lamp. */
  reach: number;
  strength: number;
  /** Houses hide it. Lights on a wall stand inside the blurred house of the height map. */
  hidden: boolean;
}
const POOLS: Readonly<Record<LightKind, Pool | null>> = {
  [LIGHT_KIND.lamp]: { reach: 44, strength: 1, hidden: true },
  [LIGHT_KIND.shop]: { reach: 9.5, strength: 0.8, hidden: false },
  [LIGHT_KIND.shelter]: { reach: 9, strength: 0.7, hidden: false },
  [LIGHT_KIND.signal]: null,
};
/** Halo: radius m, colour on the screen. */
interface Halo {
  radius: number;
  colour: readonly [number, number, number];
}
const LAMP_HALO_M = 2.1;
const SMALL_HALOS: Readonly<Partial<Record<LightKind, Halo>>> = {
  [LIGHT_KIND.shelter]: { radius: 0.8, colour: [0.5, 0.47, 0.4] },
  [LIGHT_KIND.signal]: { radius: 0.75, colour: [1, 0.52, 0.06] },
};
/** Lamps differ in age by this share of their light. */
const AGE = 0.22;

/** Numbers per halo: x, y, z, radius m; red, green, blue, `HALO`. */
export const HALO_FLOATS = 8;
/** How a halo behaves: a lamp with a shade, a blinking light, the lamp of a car. */
export const HALO = { shaded: 0, blinking: 1, plain: 2 } as const;

const chance = (x: number, z: number): number => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Discs of the lamp map (lamp-map.ts). */
export function lightDiscs(sites: readonly LightSite[]): Float32Array {
  const discs: number[] = [];
  for (const { kind, x, z, white } of sites) {
    const pool = POOLS[kind];
    if (!pool) continue;
    const age = 1 - AGE * chance(x, z);
    discs.push(x, z, pool.reach, pool.strength * age, white, Number(pool.hidden));
  }
  console.assert(discs.length % DISC_FLOATS === 0);
  return new Float32Array(discs);
}

const scaled = (rgb: typeof SODIUM | typeof WHITE): [number, number, number] => {
  const top = Math.max(...rgb);
  return [rgb[0] / top, rgb[1] / top, rgb[2] / top];
};
/** Colour of a lamp on the screen: 0 sodium, 1 white. */
export const haloOf = (white: number): [number, number, number] =>
  scaled(white > 0.5 ? WHITE : SODIUM);

/** Halos of the glow layer (glow-layer.ts). */
export function lightHalos(sites: readonly LightSite[]): Float32Array {
  const halos: number[] = [];
  for (const { kind, x, y, z, white } of sites) {
    if (kind === LIGHT_KIND.lamp) {
      halos.push(x, y, z, LAMP_HALO_M, ...haloOf(white), HALO.shaded);
      continue;
    }
    const halo = SMALL_HALOS[kind];
    if (!halo) continue;
    const how = kind === LIGHT_KIND.signal ? HALO.blinking : HALO.plain;
    halos.push(x, y, z, halo.radius, ...halo.colour, how);
  }
  return new Float32Array(halos);
}

export interface TownLights {
  /** Lights of a tile that came; null: it went away. An empty list keeps the ones known. */
  setTile(id: string, sites: readonly LightSite[] | null): void;
  /** These lights are gone for good. */
  drop(id: string): void;
  /** Counts up with every change. */
  readonly revision: number;
  /** Every light once, without those that `hides` takes out. */
  list(hides: (x: number, z: number) => boolean): LightSite[];
}

/** The coarse tiles far off have no posts: their lamps stay as they were seen from near. */
export function createTownLights(): TownLights {
  const byTile = new Map<string, readonly LightSite[]>();
  let revision = 0;
  return {
    get revision() {
      return revision;
    },
    setTile(id, sites) {
      if (!sites || (!sites.length && byTile.has(id))) return;
      if (!sites.length) return;
      byTile.set(id, sites);
      revision++;
    },
    drop(id) {
      if (byTile.delete(id)) revision++;
    },
    list: hides => [...byTile.values()].flatMap(sites => sites.filter(({ x, z }) => !hides(x, z))),
  };
}
