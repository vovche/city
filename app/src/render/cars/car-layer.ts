// Draws all cars with the pages of the town: separate batches for glass and for the
// two-sided shell around a passenger. Traffic, parked cars and the player keep their lists
// (car-lists.ts); a frame copies the visible ones into the rows of one texture.
import { CAR_FLOATS, DENT_OFFSET, LOOK_OFFSET } from '../../traffic/car-instances';
import { doorOf, patrolDoor } from '../../traffic/car-doors';
import { aim, visible, type Visit } from './car-view';
import { setDials } from './cabin-dials';
import type { CarBody } from '../../traffic/car-renderer';
import type { CityContext, CityLayer, SunView } from '../city/city-layer';
import { FRAME } from '../light/frame-block';
import type { CullView } from '../city/page-cull';
import { chooseLevel, nextDetail, REFERENCE_CAR_HEIGHT_M, type LevelChoice } from './car-levels';
import { CABIN_RANGE_M } from './car-drivers';
import type { CarLists } from './car-lists';
import { createCarShadow } from './car-shadow';
import { createCarPrograms } from './car-programs';
import { indexLevel, createCarRows, pushRow, type RowExtra, type Section } from './car-rows';
import { createStandingCars, placeKey } from './car-standing';
import type { CarStock, StockLevel, StockModel } from './car-stock';

export interface CarLayerOptions {
  lists: CarLists;
  stock: CarStock;
  rearBuses?(visit: Visit): void;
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
  readonly stats: CarStats;
}

/** The marks on the ground end here, m. */
const MARKS_END_M = 130;
const REFLECTION_REACH_M = 22;
const REAR_REACH_M = 90;
const REAR_CLOSE_M = 7;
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

export function createCarLayer(context: CityContext, options: CarLayerOptions): CarLayer {
  const { lists, stock } = options;
  const shadow = context.lean ? null : context.raw(() => createCarShadow(context, stock));
  const programs = createCarPrograms(context, options, shadow);
  const rows = createCarRows();
  const { solid, open, riding, fading, doors, marks, shadows } = rows.sections;
  const ofFrame = [solid, open, riding, fading, doors, marks];
  const standing = createStandingCars();
  const stats: CarStats = { draws: 0, cars: 0, triangles: 0, detail: 1 };
  const choice: LevelChoice = { level: 0, next: 0 };
  const extra: RowExtra = { note: 1, model: 0, driver: false, sx: 1, sy: 1, sz: 1 };
  const bodyData = new Float32Array(CAR_FLOATS);
  const mapMiddle = [NaN, NaN];
  let view!: CullView;
  let cockpit: CarBody['cockpit'];
  let lastFrame = 0;
  let zoom = 1;
  let nearest = Infinity;

  function push(
    section: Section,
    model: StockModel,
    level: StockLevel,
    note: number,
    ...[size, data, at, lean]: [...Parameters<Visit>] extends [unknown, ...infer Rest]
      ? Rest
      : never
  ): void {
    aim(extra, model, level, size);
    extra.note = note;
    const index = pushRow(rows, section, data, at, lean, view.eye, extra);
    if (index < 0 || section === marks) return;
    const glazed = section === open || section === riding;
    stats.triangles += indexLevel(section, index, level, glazed, !!extra.clearsAtlas);
  }

  const see: Visit = (model, size, data, at, lean, detailLevel) => {
    extra.clearsAtlas = false;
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
      // Only a driven, individual body can claim the cached projection. Traffic is batched.
      if (
        driven &&
        data === bodyData &&
        distance < REFLECTION_REACH_M &&
        shadow?.request(model.levels[0]!, data)
      )
        boxShadow = 2;
      push(marks, model, model.levels[0]!, boxShadow, size, data, at, null);
    }
    if (!visible(view, x, middle, z, radius)) return;
    const looks = (distance / zoom) * (REFERENCE_CAR_HEIGHT_M / size.height);
    if (looks > LOOKS_END_M) return;
    stats.cars++;
    if (context.street && distance < REFLECTION_REACH_M) {
      // Favour the player over traffic that passes between the car and camera.
      const score = distance + (data === bodyData ? 0 : REFLECTION_REACH_M);
      if (score < nearest) {
        nearest = score;
        context.street.focus(x, middle, z);
      }
    }
    const angle = lean?.[DOOR_AT] ?? 0;
    const door = angle < 0 ? patrolDoor(model.id) : angle > 0 ? doorOf(model.id) : null;
    if (door) {
      extra.door = door;
      for (const swing of [-Math.abs(angle), Math.abs(angle)]) {
        extra.swing = swing;
        push(doors, model, model.levels[0]!, 1, size, data, at, lean);
      }
      extra.door = null;
      return;
    }
    const passenger = lists.passengerCar;
    const occupied =
      passenger && Math.hypot(x - passenger.x, y - passenger.y, z - passenger.z) < 0.35;
    if (cockpit || occupied) {
      const nearest = model.levels[0]!;
      extra.clearsAtlas = nearest.solid === nearest.count;
      setDials(extra, model.id, size.kind, cockpit ?? passenger!);
      push(riding, model, nearest, 1, size, data, at, lean);
      extra.speedKmh = extra.dial = 0;
      return;
    }
    chooseLevel(model.starts, looks / stats.detail, choice);
    const level =
      detailLevel === undefined ? choice.level : Math.min(detailLevel, model.levels.length - 1);
    const next = detailLevel === undefined ? choice.next : 0;
    const now = model.levels[level]!;
    if (next > 0) {
      push(fading, model, now, 1 - next, size, data, at, lean);
      push(fading, model, model.levels[level + 1]!, -next, size, data, at, lean);
    } else {
      const glazed = now.interior && now.solid < now.count;
      const cabin = !!now.cabin && !context.lean && distance < CABIN_RANGE_M;
      const inside = (glazed || cabin) && open.used < open.capacity;
      extra.clearsAtlas = inside && now.solid === now.count;
      push(inside ? open : solid, model, now, 1, size, data, at, lean);
    }
  };

  // The sun and mirror passes never run together. Reuse the sun rows, skipping
  // the car around the driver and its detailed cabin, even at bumper distance.
  const behind: Visit = (model, size, data, at, lean) => {
    if (cockpit && data === bodyData) return;
    const x = data[at + 12]!,
      y = data[at + 13]!,
      z = data[at + 14]!;
    if (!visible(view, x, y + size.height / 2, z, size.length * 0.6)) return;
    const d = Math.hypot(x - view.eye[0]!, z - view.eye[2]!);
    if (d > REAR_REACH_M) return;
    const level = Math.max(0, model.levels.length - (d < REAR_CLOSE_M ? 3 : 2));
    extra.driver = isDriven(data, at);
    extra.clearsAtlas = false;
    push(shadows, model, model.levels[level]!, 1, size, data, at, lean);
    push(marks, model, model.levels[0]!, 1, size, data, at, null);
  };

  const cast: Visit = (model, size, data, at, lean) => {
    extra.clearsAtlas = false;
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
    cockpit = undefined;
    extra.seatTravel = 0;
    extra.flatTyres = 0;
    for (const { spec, data, count } of lists.lists) {
      const model = stock.find(spec.id);
      if (model) for (let i = 0; i < count; i++) visit(model, spec, data, i * CAR_FLOATS, null);
    }
    for (const body of lists.bodies) {
      const { mesh, look, dent, size, model: id } = body;
      const model = stock.find(id);
      if (!model || !mesh.isEnabled()) continue;
      cockpit = body.cockpit;
      extra.seatTravel = body.seatTravel ?? 0;
      extra.flatTyres = body.flatTyres ?? 0;
      bodyData.set(mesh.computeWorldMatrix().m);
      bodyData.set(look, LOOK_OFFSET);
      bodyData.set(dent, DENT_OFFSET);
      visit(model, size, bodyData, 0, body.lean, body.detailLevel);
    }
  }

  return {
    stats,
    setPictures: programs.setPictures,
    ready: programs.ready,
    updateMap: () => shadow?.update() ?? false,
    prepare(next) {
      view = next;
      const seconds = performance.now() / 1000;
      const { height, fov } = options.picture();
      zoom = (height / REFERENCE_HEIGHT_PX) * (Math.tan(REFERENCE_FOV_RAD / 2) / Math.tan(fov / 2));
      stats.draws = stats.cars = stats.triangles = 0;
      for (const section of ofFrame) section.used = 0;
      nearest = Infinity;
      standing.begin();
      forEach(see);
      if (context.street && nearest === Infinity) {
        // On foot only a wet road still needs a local reflection.
        if (context.frame.values[FRAME.halo + 3]! > 0.35)
          context.street.focus(view.eye[0]!, view.eye[1]!, view.eye[2]!);
        else context.street.focus(NaN, NaN, NaN);
      }
      if (standing.end(seconds - lastFrame)) options.refreshSun();
      lastFrame = seconds;
      stats.detail = nextDetail(stats.detail, stats.triangles, options.triangleBudget);
      for (const section of ofFrame) programs.upload(rows, section);
    },
    draw() {
      stats.draws += programs.drawCars(solid, false);
      stats.draws += programs.drawCars(open, false);
      stats.draws += programs.drawCars(fading, true);
      stats.draws += programs.drawBothSides(doors);
      stats.draws += programs.drawBothSides(riding);
    },
    drawLate() {
      stats.draws += programs.drawMarks(marks);
      stats.draws += programs.drawGlass(open);
      stats.draws += programs.drawGlass(riding);
    },
    drawRear(rear) {
      const { triangles } = stats;
      view = rear;
      shadows.used = marks.used = 0;
      forEach(behind);
      extra.seatTravel = 0;
      options.rearBuses?.(behind);
      stats.triangles = triangles;
      programs.upload(rows, shadows);
      programs.upload(rows, marks);
      programs.drawCars(shadows, false);
      programs.drawMarks(marks);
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
      shadow?.dispose();
      programs.dispose();
      stock.dispose();
    },
  };
}
