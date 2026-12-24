// Knows the breakable things around the car. A tile is taken apart when the car comes near, a
// little every frame; its things stay known until the tile is unloaded or loaded again.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { findProps, type PropObject, type PropSource } from './prop-objects';
import { propMeshes, readPropSources } from './prop-sources';

/** Tiles closer than this are prepared, m: about five seconds of driving. */
const AHEAD_M = 110;
const CELL_M = 12;
/** Things sorted into cells between two breaks. */
const STRIDE = 256;
/** Longest half size of a thing, m. */
const REACH_M = 5.5;

export type TileThing = PropObject<Mesh>;

export interface TileProvider {
  /** Meshes of the loaded tiles; the list of a tile is a new one after every reload. */
  chunkMeshes: ReadonlyMap<string, readonly AbstractMesh[]>;
}

interface Tile {
  meshes: readonly AbstractMesh[];
  props: Mesh[];
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  job: Generator<void, Prepared> | null;
  cells: Cells | null;
}

type Cells = Map<number, TileThing[]>;
interface Prepared {
  things: TileThing[];
  cells: Cells;
}

export interface PropIndexOptions {
  world(): TileProvider | null;
  groundAt(x: number, z: number): number;
  /** The things of a tile are known, for the first time or again after a reload. */
  onTile(things: readonly TileThing[]): void;
}

export interface PropIndex {
  /** Works for at most about `budgetMs` on the tiles near (x, z). */
  pump(x: number, z: number, budgetMs: number): void;
  /** Things that can touch a square of `reach` around (x, z). */
  forEachNear(x: number, z: number, reach: number, visit: (thing: TileThing) => void): void;
  /** Tiles near the car that are not ready yet. */
  pending(): number;
  count(): number;
  /** The longest a single call of `pump` has taken, ms. */
  slowestMs(): number;
  clear(): void;
}

const cellOf = (x: number, z: number): number =>
  Math.floor(x / CELL_M) * 2 ** 20 + Math.floor(z / CELL_M);

export function createPropIndex(options: PropIndexOptions): PropIndex {
  const tiles = new Map<string, Tile>();
  let waiting = 0;
  let slowest = 0;

  const open = (meshes: readonly AbstractMesh[]): Tile => {
    const tile: Tile = {
      meshes,
      props: propMeshes(meshes),
      minX: Infinity,
      minZ: Infinity,
      maxX: -Infinity,
      maxZ: -Infinity,
      job: null,
      cells: null,
    };
    for (const mesh of tile.props) {
      const { minimumWorld: min, maximumWorld: max } = mesh.getBoundingInfo().boundingBox;
      tile.minX = Math.min(tile.minX, min.x);
      tile.minZ = Math.min(tile.minZ, min.z);
      tile.maxX = Math.max(tile.maxX, max.x);
      tile.maxZ = Math.max(tile.maxZ, max.z);
    }
    return tile;
  };

  /** Follows the loaded tiles; one new tile per call, its meshes are looked through at once. */
  const follow = (): void => {
    const loaded = options.world()?.chunkMeshes;
    for (const [id, tile] of tiles) if (loaded?.get(id) !== tile.meshes) tiles.delete(id);
    if (!loaded || tiles.size === loaded.size) return;
    for (const [id, meshes] of loaded)
      if (!tiles.has(id)) {
        tiles.set(id, open(meshes));
        return;
      }
  };

  function* prepare(props: readonly Mesh[]): Generator<void, Prepared> {
    const sources: PropSource<Mesh>[] = [];
    for (const mesh of props) {
      sources.push(...(yield* readPropSources(mesh)));
      yield;
    }
    const things = yield* findProps(sources, options.groundAt);
    yield;
    const cells: Cells = new Map();
    for (let i = 0; i < things.length; i++) {
      const thing = things[i]!;
      const key = cellOf(thing.box.cx, thing.box.cz);
      const cell = cells.get(key);
      if (cell) cell.push(thing);
      else cells.set(key, [thing]);
      if (i % STRIDE === STRIDE - 1) yield;
    }
    return { things, cells };
  }

  const near = (tile: Tile, x: number, z: number, margin: number): boolean =>
    x > tile.minX - margin &&
    x < tile.maxX + margin &&
    z > tile.minZ - margin &&
    z < tile.maxZ + margin;

  return {
    pump(x, z, budgetMs) {
      const started = performance.now();
      const until = started + budgetMs;
      follow();
      waiting = 0;
      for (const tile of tiles.values()) {
        if (tile.cells || !tile.props.length || !near(tile, x, z, AHEAD_M)) continue;
        waiting++;
        tile.job ??= prepare(tile.props);
        while (performance.now() < until) {
          const step = tile.job.next();
          if (!step.done) continue;
          tile.job = null;
          tile.cells = step.value.cells;
          options.onTile(step.value.things);
          waiting--;
          break;
        }
      }
      slowest = Math.max(slowest, performance.now() - started);
    },
    forEachNear(x, z, reach, visit) {
      const margin = reach + REACH_M;
      for (const tile of tiles.values()) {
        if (!tile.cells || !near(tile, x, z, margin)) continue;
        for (let ix = Math.floor((x - margin) / CELL_M); ix * CELL_M <= x + margin; ix++)
          for (let iz = Math.floor((z - margin) / CELL_M); iz * CELL_M <= z + margin; iz++) {
            const cell = tile.cells.get(ix * 2 ** 20 + iz);
            if (cell) for (const thing of cell) visit(thing);
          }
      }
    },
    pending: () => waiting,
    slowestMs: () => slowest,
    count() {
      let total = 0;
      for (const { cells } of tiles.values())
        for (const cell of cells?.values() ?? []) total += cell.length;
      return total;
    },
    clear: () => tiles.clear(),
  };
}
