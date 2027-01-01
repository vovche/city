// The plan of the yards, cell by cell: what is asked for is planned once and kept. Pure, runs in
// the worker.
import { isBlock, layBlockYard, layHalo } from './block-patches';
import { CHANNEL, EARTH } from './cover-kinds';
import { layGround, measureGround, type GroundArea } from './ground-patches';
import type { Ground, HouseRow, Patch, Plot, RoadRow, YardPlan } from './plan-types';
import { createPlotPlanner } from './plot-planner';
import { createTownIndex, isLandmarkBox, type House } from './town-index';
import { layYard } from './yard-patches';

/** Side of a cell, m. */
export const PLAN_CELL_M = 256;
/** A yard reaches at most this far out of the cell its house stands in, m. */
export const PLAN_REACH_M = 80;
/** Things that belong to an area stand at most this far outside of it, m. */
const AROUND_M = 20;
/** A box thinner than this is a railing, m. */
const RAIL_M = 0.35;

export interface PlannerInput {
  buildings: readonly HouseRow[];
  regionBuildings: readonly HouseRow[];
  roads: readonly RoadRow[];
  regionRoads: readonly RoadRow[];
  /** Rows of `buildings` that have a fence with a gate in the present map package. */
  fenced: ReadonlySet<number>;
  /** Plots of the map package by house, instead of planned ones. */
  plots?: ReadonlyMap<number, Plot> | undefined;
  grounds: readonly Ground[];
  /** Parked cars: x, z, direction x, z, length, width. */
  cars: readonly (readonly number[])[];
  /** The railings of bridges stand in `buildings` too: no yard and no bare strip under them. */
  skipRails?: boolean | undefined;
}

export interface YardPlanner {
  cell(cx: number, cz: number): YardPlan;
}

/** Where a car stands every night no grass grows; on asphalt nobody sees it. */
function parkedOut([x, z, ux, uz, length]: readonly number[]): Patch {
  return {
    x: x!,
    z: z!,
    ux: ux!,
    uz: uz!,
    halfU: length! / 2 + 0.9,
    halfV: 1.35,
    round: 0.8,
    channel: CHANNEL.earth,
    weight: 0.9,
    kind: EARTH.gravelly,
    turned: false,
    seed: 0,
  };
}

const emptyPlan = (): YardPlan => ({ plots: [], areas: [], patches: [], spots: [] });

export const cellOf = (v: number): number => Math.floor(v / PLAN_CELL_M);

export function createYardPlanner(input: PlannerInput): YardPlanner {
  const town = createTownIndex(
    [...input.buildings, ...input.regionBuildings],
    [...input.roads, ...input.regionRoads],
  );
  const planner = createPlotPlanner(town, id => input.fenced.has(id));
  const grounds = input.grounds.map(measureGround);
  const cells = new Map<string, YardPlan>();
  const cars = new Map<string, (readonly number[])[]>();
  for (const car of input.cars) {
    const key = `${cellOf(car[0]!)},${cellOf(car[1]!)}`;
    const list = cars.get(key);
    if (list) list.push(car);
    else cars.set(key, [car]);
  }
  const houses = new Map<string, House[]>();
  for (const house of town.houses) {
    if (isLandmarkBox(house) || (input.skipRails && house.halfShort * 2 < RAIL_M)) continue;
    const key = `${cellOf(house.x)},${cellOf(house.z)}`;
    const list = houses.get(key);
    if (list) list.push(house);
    else houses.set(key, [house]);
  }

  const areaPlans = new Map<GroundArea, YardPlan>();
  function areaPlan(area: GroundArea): YardPlan {
    let known = areaPlans.get(area);
    if (!known) {
      areaPlans.set(area, (known = emptyPlan()));
      layGround(town, area, known);
    }
    return known;
  }

  /** What is painted later lies on top: areas, yards, then what hugs the walls. */
  function plan(cx: number, cz: number): YardPlan {
    const found = emptyPlan();
    // An area may be larger than a cell: every cell it touches knows all of its ground.
    for (const area of grounds) {
      if (cellOf(area.x0 - AROUND_M) > cx || cellOf(area.x1 + AROUND_M) < cx) continue;
      if (cellOf(area.z0 - AROUND_M) > cz || cellOf(area.z1 + AROUND_M) < cz) continue;
      const laid = areaPlan(area);
      found.areas.push(...laid.patches);
      for (const spot of laid.spots)
        if (cellOf(spot.x) === cx && cellOf(spot.z) === cz) found.spots.push(spot);
    }
    const here = houses.get(`${cx},${cz}`) ?? [];
    for (const house of here) {
      if (isBlock(house)) layBlockYard(town, house, found);
      else {
        const plot = input.plots ? (input.plots.get(house.id) ?? null) : planner.plan(house);
        if (!plot) continue;
        found.plots.push(plot);
        layYard(plot, found);
      }
    }
    for (const car of cars.get(`${cx},${cz}`) ?? []) found.patches.push(parkedOut(car));
    for (const house of here) layHalo(house, found);
    return found;
  }

  return {
    cell(cx, cz) {
      const key = `${cx},${cz}`;
      let known = cells.get(key);
      if (!known) cells.set(key, (known = plan(cx, cz)));
      return known;
    },
  };
}
