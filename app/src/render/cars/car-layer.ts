// Draws all cars with the pages of the town: at most three draw calls for the cars, one for the
// ground around them and two for their lamps. Traffic, parked cars and the player keep their lists
// (car-lists.ts); a frame copies the visible ones into the rows of one texture.
import { CAR_FLOATS, DENT_OFFSET, LOOK_OFFSET } from '../../traffic/car-instances';
import { doorOf } from '../../traffic/car-doors';
import { CAR_DIMENSIONS } from '../../traffic/car-model';
import type { CarBody } from '../../traffic/car-renderer';
import type { CityContext, CityLayer, SunView } from '../city/city-layer';
import type { CullView } from '../city/page-cull';
import { chooseLevel, nextDetail, REFERENCE_CAR_HEIGHT_M, type LevelChoice } from './car-levels';
import type { CarLists } from './car-lists';
import { createCarPrograms } from './car-programs';
import { createCarRows, pushRow, type RowExtra, type Section } from './car-rows';
import { createStandingCars, placeKey } from './car-standing';
import type { CarStock, StockLevel, StockModel } from './car-stock';

export interface CarLayerOptions {
  lists: CarLists;
  stock: CarStock;
  /** Most triangles of cars in a picture; beyond it all cars get coarser together. */
  triangleBudget: number;
  /** Height of the picture, pixels, and the field of view of the camera, rad. */
  picture(): { height: number; fov: number };
  /** The sun map must be drawn again. */
  refreshSun(): void;
  /** Height map of the town and the metres its full red channel stands for. */
  heights: WebGLTexture;
  metresOfRed: number;
}

export interface CarStats {
  draws: number;
  cars: number;
  triangles: number;
  /** Common factor of all level distances; 1 = the budget is not reached. */
  detail: number;
}

export interface CarLayer extends CityLayer {
  setPictures(texture: WebGLTexture): void;
  /** Layer and place of the number plates (x, y, width, height), 0…1. */
  setPlates(layer: number, place: readonly [number, number, number, number]): void;
  readonly stats: CarStats;
}

type Size = CarBody['size'];
type Visit = (
  model: StockModel,
  size: Size,
  data: ArrayLike<number>,
  at: number,
  lean: ArrayLike<number> | null,
) => void;

/** The marks on the ground end here, m. */
const MARKS_END_M = 130;
/** A car out of sight still throws its shadow into the picture, m. */
const SHADOW_REACH_M = 3;
const REFERENCE_HEIGHT_PX = 900;
const REFERENCE_FOV_RAD = 0.8;
/** A car is left out where the reference picture would show it 2.5 pixels high, m. */
const LOOKS_END_M = 620;
/** The sun map covers about this much around its middle, m. */
const SUN_MAP_REACH_M = 125;
/** The level that casts shadows, counted from the end: the one before the silhouette. */
const CASTING_LEVEL_FROM_END = 2;

/** Place of the door angle in the lean of a body (car-bodies.ts). */
const DOOR_AT = 3;

/** Somebody drives it: its lamps are on after dusk, and it has no place in the sun map. */
const isDriven = (data: ArrayLike<number>, at: number): boolean =>
  data[at + LOOK_OFFSET + 3]! % 2 === 1;

function visible({ planes }: CullView, x: number, y: number, z: number, r: number): boolean {
  for (let o = 0; o < 16; o += 4) {
    const a = planes[o]!;
    const b = planes[o + 1]!;
    const c = planes[o + 2]!;
    if (a * x + b * y + c * z + planes[o + 3]! < -r * Math.sqrt(a * a + b * b + c * c))
      return false;
  }
  return true;
}

export function createCarLayer(context: CityContext, options: CarLayerOptions): CarLayer {
  const { lists, stock } = options;
  const programs = createCarPrograms(context, options);
  const rows = createCarRows();
  const { solid, open, fading, doors, marks, shadows } = rows.sections;
  const ofFrame = [solid, open, fading, doors, marks];
  const standing = createStandingCars();
  const stats: CarStats = { draws: 0, cars: 0, triangles: 0, detail: 1 };
  const choice: LevelChoice = { level: 0, next: 0 };
  const extra: RowExtra = { note: 1, model: 0, driver: false, sx: 1, sy: 1, sz: 1 };
  const bodyData = new Float32Array(CAR_FLOATS);
  const mapMiddle = [NaN, NaN];
  let view!: CullView;
  let lastFrame = 0;
  let zoom = 1;

  /** Rows of silhouettes are stretched from their standard size to the model's. */
  function aim(model: StockModel, level: StockLevel, size: Size): void {
    const own = level.row === model.row;
    const standard = CAR_DIMENSIONS[size.kind];
    extra.model = level.row;
    extra.sx = own ? 1 : size.width / standard.width;
    extra.sy = own ? 1 : size.height / standard.height;
    extra.sz = own ? 1 : size.length / standard.length;
  }

  function push(
    section: Section,
    model: StockModel,
    level: StockLevel,
    note: number,
    ...[size, data, at, lean]: [...Parameters<Visit>] extends [unknown, ...infer Rest]
      ? Rest
      : never
  ): void {
    aim(model, level, size);
    extra.note = note;
    const index = pushRow(rows, section, data, at, lean, view.eye, extra);
    if (index < 0) return;
    const { offset, count, solid: opaque } = level;
    section.counts[index] = section === open ? opaque : count;
    section.offsets[index] = offset;
    section.glassCounts[index] = count - opaque;
    section.glassOffsets[index] = offset + opaque * 4;
    stats.triangles += count / 3;
  }

  const see: Visit = (model, size, data, at, lean) => {
    const { eye } = view;
    const x = data[at + 12]!;
    const y = data[at + 13]!;
    const z = data[at + 14]!;
    const driven = isDriven(data, at);
    let boxShadow = 1;
    if (!driven) {
      const near =
        Math.abs(x - mapMiddle[0]!) < SUN_MAP_REACH_M &&
        Math.abs(z - mapMiddle[1]!) < SUN_MAP_REACH_M;
      if (standing.see(placeKey(x, z), near)) boxShadow = 0;
    }
    const middle = y + size.height / 2;
    const radius = size.length * 0.6;
    if (!visible(view, x, middle, z, radius + SHADOW_REACH_M)) return;
    const distance = Math.hypot(x - eye[0]!, y - eye[1]!, z - eye[2]!);
    extra.driver = driven;
    if (distance < MARKS_END_M) {
      push(marks, model, model.levels[0]!, boxShadow, size, data, at, null);
      stats.triangles -= model.levels[0]!.count / 3;
    }
    if (!visible(view, x, middle, z, radius)) return;
    const looks = (distance / zoom) * (REFERENCE_CAR_HEIGHT_M / size.height);
    if (looks > LOOKS_END_M) return;
    stats.cars++;
    const door = lean?.[DOOR_AT] ? doorOf(model.id) : null;
    if (door) {
      extra.door = door;
      for (const swing of [-lean![DOOR_AT]!, lean![DOOR_AT]!]) {
        extra.swing = swing;
        push(doors, model, model.levels[0]!, 1, size, data, at, lean);
      }
      extra.door = null;
      return;
    }
    chooseLevel(model.starts, looks / stats.detail, choice);
    const { level, next } = choice;
    const now = model.levels[level]!;
    if (next > 0) {
      push(fading, model, now, 1 - next, size, data, at, lean);
      push(fading, model, model.levels[level + 1]!, -next, size, data, at, lean);
    } else push(now.solid < now.count ? open : solid, model, now, 1, size, data, at, lean);
  };

  const cast: Visit = (model, size, data, at, lean) => {
    if (isDriven(data, at)) return;
    const x = data[at + 12]!;
    const z = data[at + 14]!;
    if (!visible(view, x, data[at + 13]! + size.height / 2, z, size.length * 0.6)) return;
    const level = model.levels[Math.max(0, model.levels.length - CASTING_LEVEL_FROM_END)]!;
    extra.driver = false;
    push(shadows, model, level, 1, size, data, at, lean);
    standing.cast(placeKey(x, z));
  };

  function forEach(visit: Visit): void {
    for (const { spec, data, count } of lists.lists) {
      const model = stock.find(spec.id);
      if (model) for (let i = 0; i < count; i++) visit(model, spec, data, i * CAR_FLOATS, null);
    }
    for (const { mesh, look, dent, lean, size, model: id } of lists.bodies) {
      const model = stock.find(id);
      if (!model || !mesh.isEnabled()) continue;
      bodyData.set(mesh.computeWorldMatrix().m);
      bodyData.set(look, LOOK_OFFSET);
      bodyData.set(dent, DENT_OFFSET);
      visit(model, size, bodyData, 0, lean);
    }
  }

  return {
    stats,
    setPictures: programs.setPictures,
    setPlates: programs.setPlates,
    ready: programs.ready,
    prepare(next) {
      view = next;
      const seconds = performance.now() / 1000;
      const { height, fov } = options.picture();
      zoom = (height / REFERENCE_HEIGHT_PX) * (Math.tan(REFERENCE_FOV_RAD / 2) / Math.tan(fov / 2));
      stats.draws = stats.cars = stats.triangles = 0;
      for (const section of ofFrame) section.used = 0;
      standing.begin();
      forEach(see);
      if (standing.end(seconds - lastFrame)) options.refreshSun();
      lastFrame = seconds;
      stats.detail = nextDetail(stats.detail, stats.triangles, options.triangleBudget);
      for (const section of ofFrame) programs.upload(rows, section);
    },
    draw() {
      stats.draws += programs.drawCars(solid, false);
      stats.draws += programs.drawCars(open, false);
      stats.draws += programs.drawCars(fading, true);
      stats.draws += programs.drawDoors(doors);
    },
    drawLate() {
      stats.draws += programs.drawMarks(marks);
      stats.draws += programs.drawGlass(open);
    },
    drawDepth(sun: SunView) {
      const { triangles } = stats;
      view = sun;
      shadows.used = 0;
      mapMiddle[0] = sun.eye[0]!;
      mapMiddle[1] = sun.eye[2]!;
      standing.clearCast();
      forEach(cast);
      stats.triangles = triangles;
      programs.upload(rows, shadows);
      programs.drawShadows(shadows);
    },
    dispose() {
      programs.dispose();
      stock.dispose();
    },
  };
}
