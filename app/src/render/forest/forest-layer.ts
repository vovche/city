// The forest among the layers of the town: near trees as models, far ones as pictures, their shade
// in the sun map, and the few that fall.
import type { CityContext, CityLayer } from '../city/city-layer';
import { createFallingTrees } from './falling-trees';
import type { FarPass } from './far-pass';
import type { ForestLook } from './forest-reach';
import { forRunsInBox, rowsInBox, type Plants } from './plants';
import { createTreeChoice, LEVELS, PICTURES_TO, type TreeList } from './tree-choice';
import type { TreeGeometry } from './tree-geometry';
import type { TreeLibrary } from './tree-library';
import { TREE_PART, type TreePass } from './tree-pass';

export interface Forest extends CityLayer {
  /** Rows of `trees.json` for collision and planners: x, y, z, scale, old species, yaw. */
  treesInBox(minX: number, minZ: number, maxX: number, maxZ: number): ReturnType<typeof rowsInBox>;
  /** Knocks the tree nearest to a place over, towards dx, dz; false when none stands there. */
  fell(x: number, z: number, dx: number, dz: number): boolean;
  /** Puts all fallen trees back. */
  replant(): void;
  /** End of the drawn forest, m; the land must reach as far. */
  setEnd(metres: number): void;
  /** The reaches in use; a change counts from the next frame on. */
  readonly look: ForestLook;
  readonly stats: { draws: number; triangles: number; solid: number; megabytes: number };
}

export interface ForestParts {
  context: CityContext;
  look: ForestLook;
  plants: Plants;
  library: TreeLibrary;
  geometry: TreeGeometry;
  solid: TreePass;
  far: FarPass;
  /** Called when the shade of the trees has changed. */
  onShade(): void;
}

/** A tree is hit when its trunk stands this close to the blow, m. */
const HIT_M = 2.5;
/** Half the side of the near sun map, and how far it can reach over the ground at a low sun, m. */
const SUN_MAP_HALF_M = 110;
const SHADE_REACH_M = 260;
/** Longest step of time a falling tree takes at once, s. */
const LONGEST_STEP_S = 0.1;

export function createForest(parts: ForestParts): Forest {
  const { context, look, plants, library, geometry, solid, far, onShade } = parts;
  const choice = createTreeChoice(plants, library, look.solid);
  const shade = createTreeChoice(plants, library, look.solid);
  const single = createTreeChoice(plants, library, look.solid);
  const [shown, shading, fallingBatch] = [0, 1, 2].map(() => solid.createBatch()) as [
    ReturnType<TreePass['createBatch']>,
    ReturnType<TreePass['createBatch']>,
    ReturnType<TreePass['createBatch']>,
  ];
  const falling = createFallingTrees();
  const gone = new Set<number>();
  let last = 0;

  function setGone(plant: number, on: boolean): void {
    if (on) gone.add(plant);
    else gone.delete(plant);
    choice.setHidden(plant, on);
    shade.setHidden(plant, on);
    far.setHidden(plant, on);
  }

  return {
    ready: () => [solid.ready(), far.ready()].every(Boolean),
    prepare(view) {
      solid.stats.draws = solid.stats.triangles = 0;
      const now = performance.now() / 1000;
      const seconds = Math.min(now - last, LONGEST_STEP_S);
      last = now;
      choice.choose(view, seconds);
      shown.upload(choice.list);
      if (falling.trees.length) falling.update(seconds);
    },
    draw() {
      solid.draw(shown, TREE_PART.wood);
    },
    drawLate(view) {
      solid.draw(shown, TREE_PART.leaves);
      for (const tree of falling.trees) {
        single.chooseOne(view.eye, tree.plant, tree.sunk);
        fallingBatch.upload(single.list);
        solid.drawFalling(fallingBatch, tree.axisX, tree.axisZ, tree.angle);
      }
      far.draw(view, choice.ends[LEVELS - 1]! * PICTURES_TO, choice.list);
      context.gl.bindVertexArray(null);
    },
    drawDepth(view) {
      const [x, , z] = view.eye as unknown as [number, number, number];
      const reach = Math.min(SUN_MAP_HALF_M * 2, SHADE_REACH_M);
      shade.chooseAll(view, x, z, reach, look.shadowTriangles);
      shading.upload(shade.list as TreeList);
      solid.drawDepth(shading);
    },
    treesInBox: (minX, minZ, maxX, maxZ) => rowsInBox(plants, minX, minZ, maxX, maxZ, gone),
    fell(x, z, dx, dz) {
      let nearest = -1;
      let best = HIT_M;
      forRunsInBox(plants, x - HIT_M, z - HIT_M, x + HIT_M, z + HIT_M, (from, to) => {
        for (let i = from; i < to; i++) {
          const away = Math.hypot(plants.x[i]! - x, plants.z[i]! - z);
          if (away < best && !gone.has(i)) {
            best = away;
            nearest = i;
          }
        }
      });
      if (nearest < 0) return false;
      setGone(nearest, true);
      falling.add(nearest, dx, dz);
      onShade();
      return true;
    },
    replant() {
      falling.trees.length = 0;
      for (const plant of [...gone]) setGone(plant, false);
      onShade();
    },
    look,
    setEnd(metres) {
      far.reach.end = metres;
    },
    get stats() {
      return {
        draws: solid.stats.draws + far.stats.draws,
        triangles: Math.round(solid.stats.triangles + far.stats.triangles),
        solid: shown.instances,
        megabytes: +((solid.bytes + geometry.bytes + far.bytes) / 2 ** 20).toFixed(1),
      };
    },
    dispose() {
      solid.dispose();
      far.dispose();
      geometry.dispose();
    },
  };
}
