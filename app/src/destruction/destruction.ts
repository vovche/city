// Everything the driven car can break or push, behind one door: the drive asks for its contacts,
// the frame loop lets time pass, the session says which car is driven.
import type { RoomBreaks } from '../net/room-breaks';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { AudioEngine } from '../audio/engine';
import type { CarDamage } from '../drive/car-bodies';
import type { CityCollision } from '../drive/city-collision';
import type { MovingBody } from '../drive/impact-geometry';
import type { VehicleContacts } from '../drive/vehicle-contacts';
import type { Quality } from '../render/quality-levels';
import { createBridgeBreaks } from './bridge-breaks';
import type { BridgeRailings } from '../render/bridge-railings';
import { createBrokenProps, type LampDown } from './broken-props';
import { createCarContacts, type CarHit, type CrashTraffic } from './car-contacts';
import { createCrashEffects, type HitMaterial } from './crash-effects';
import { createDrivenBody, readDriven, writeDriven, type DrivenBody } from './driven-body';
import { carMass, onBody, setMass } from './impulse';
import { createPlayerDamage } from './player-damage';
import { createMeshTown } from './mesh-stage';
import type { PropIndex, TileProvider } from './prop-index';
import type { PropTown } from './prop-stage';
import { createShovedCars, damageOf, type ShovedCar } from './shoved-cars';
import { createSolidContacts } from './solid-contacts';
import { createTreeTrunks, type TreesInBox } from './tree-trunks';
import { createViewTest } from './view-test';

/** Time one frame may spend on taking a tile apart, ms. */
const INDEX_BUDGET_MS = 0.8;
/** The tiles are prepared around the place the car reaches in this time, s. */
const LOOK_AHEAD_S = 1.5;
/** Knocks against the same wall or tree closer than this are one knock, s. */
const KNOCK_PAUSE_S = 0.3;
const LOUD_KNOCK_MPS = 2;
/** A blow against a car that is more than a touch, m/s. */
const RAM_MPS = 3;
/** Chips fly off at this height of the bodywork, m. */
const BUMPER_M = 0.6;
/** A car of this mass pays the usual speed for what it breaks, kg. */
const PLAIN_MASS_KG = 1300;
const TOLL = { least: 0.5, most: 1.6 };
/** Street signals this close to the hinge of a level-crossing arm belong to the crossing, m. */
const CROSSING_M = 3.5;
/** Hits on cars and walls dent fully, on street furniture only a little. */
const PROP_DENT = 0.35;

export interface DestructionOptions {
  breaks?: RoomBreaks | undefined;
  scene: Scene;
  quality: Quality;
  /** 0…1 daylight. */
  light: number;
  audio: Pick<AudioEngine, 'play'>;
  collision: CityCollision;
  traffic(): CrashTraffic | null;
  /** The drawn bridge railings, once they exist. */
  railings?(): BridgeRailings | null;
  world(): TileProvider | null;
  /** Where the breakable things come from; without it from the meshes of `world`. */
  town?: PropTown | undefined;
  treesInBox: TreesInBox;
  surfaceAt(x: number, z: number): number | null;
  /** Height of the player, on foot or at the wheel. */
  level?(): number;
  /** True next to the hinge of a level-crossing arm. */
  atCrossing(x: number, z: number, reach: number): boolean;
  drawShoved(car: ShovedCar): void;
  /** The damage a car the player left has already. */
  damageOfCar?(id: number): CarDamage | null;
  /** The heads of a lamp went out with it, or null: it stands again. */
  lampDown?: LampDown;
  dent(mesh: Mesh, amount: number, localX: number, localZ: number): void;
  /** The driven car has rammed another car, or broken a street thing. */
  onRam?(): void;
  onSmash?(): void;
  jolt(trauma: number, kickRad: number): void;
}

export interface Destruction {
  /** Something hit the bodywork of the driven car at (x, z). */
  shot(x: number, z: number, amount: number): void;
  readonly contacts: VehicleContacts;
  /** The player sat down in this car: it is as good as new. */
  board(mesh: Mesh, size: { length: number; width: number }): void;
  /** Mass of the driven car in crashes, kg; null = guessed from its footprint. */
  weigh(mass: number | null): void;
  /** The breakable things that stand within `reach` of a point. */
  forEachThing: PropIndex['forEachNear'];
  /** Once per frame; `driven` is the running car, null on foot. */
  update(dt: number, player: { x: number; y: number; z: number }, driving: boolean): void;
  /** Shoved cars that still slide, for the people on their way. */
  forEachMovingCar(visit: (body: MovingBody) => void): void;
  /** Parked cars that were pushed off their place, for the drivers behind them. */
  forEachDisplaced(visit: (car: Readonly<ShovedCar>) => void): void;
  state(): DestructionState;
  dispose(): void;
}

export interface DestructionState {
  damage: number;
  /** Breakable things known around the car, and tiles that are still being prepared. */
  things: number;
  pending: number;
  /** The longest slice of that work so far, ms. */
  slowestSliceMs: number;
  /** The longest single hit so far, ms. */
  slowestHitMs: number;
  broken: number;
  bodies: number;
  /** Where the pieces of broken things are. */
  pieces(): { x: number; y: number; z: number; key: string; sleeping: boolean }[];
  /** The breakable things within `reach` of a point, for tests and scripted runs. */
  near(x: number, z: number, reach: number): { kind: string; x: number; z: number; key: string }[];
}

export function createDestruction(options: DestructionOptions): Destruction {
  const { scene, quality, collision, traffic } = options;
  const effects = createCrashEffects(scene, options);
  const inView = createViewTest(scene);
  const damage = createPlayerDamage();
  let mesh: Mesh | null = null;
  let me: DrivenBody = createDrivenBody(4.5, 1.8);
  let knockIn = 0;
  const last = { x: 0, z: 0, vx: 0, vz: 0 };

  const terrainAt = (x: number, z: number): number => collision.heightAt(x, z);
  const roadAt = (x: number, z: number): number => options.surfaceAt(x, z) ?? terrainAt(x, z);

  const chips = (
    material: HitMaterial,
    x: number,
    z: number,
    vx: number,
    vz: number,
    closing: number,
  ): void => {
    const ground = roadAt(x, z);
    effects.hit({ material, x, y: ground + BUMPER_M, z, vx, vz, closing, ground });
  };

  /** The bodywork of the driven car takes a blow at a place in the world. */
  const dent = (x: number, z: number, amount: number): void => {
    if (!mesh || amount <= 0) return;
    const at = onBody(me.box, x, z);
    options.dent(mesh, damage.add(amount), at.x, at.z);
  };

  /** Something that stayed where it was stopped the car. */
  const knock = (material: HitMaterial, x: number, z: number, closing: number): void => {
    if (knockIn > 0 || closing < LOUD_KNOCK_MPS) return;
    knockIn = KNOCK_PAUSE_S;
    chips(material, x, z, -me.vx * 0.3, -me.vz * 0.3, closing);
    effects.shake(closing);
    dent(x, z, damageOf(closing));
  };

  const shoved = createShovedCars({
    collision,
    draw: options.drawShoved,
    level: options.level,
    onSlide: car => solids.sweep(car),
    damageOfCar: options.damageOfCar,
    meetTraffic: car => cars.slideInto(car),
    inView,
    onKnock(x, z, closing) {
      if (closing > LOUD_KNOCK_MPS) chips('car', x, z, 0, 0, closing);
    },
  });
  const cars = createCarContacts({
    collision,
    shoved,
    traffic,
    level: options.level,
    onHit({ x, z, closing, damage: amount }: CarHit) {
      if (closing < LOUD_KNOCK_MPS || knockIn > 0) return;
      knockIn = KNOCK_PAUSE_S;
      chips('car', x, z, me.vx, me.vz, closing);
      effects.shake(closing);
      dent(x, z, amount);
      if (closing >= RAM_MPS) options.onRam?.();
    },
  });
  const town: PropTown = options.town ?? createMeshTown(scene, options.world);
  const props = createBrokenProps({
    scene,
    room: options.breaks,
    stage: town.stage,
    quality,
    effects,
    walls: collision,
    terrainAt,
    surfaceAt: options.surfaceAt,
    inView,
    lampDown: options.lampDown,
  });
  const index = town.openIndex({ groundAt: terrainAt, onTile: props.welcome });
  const solids = createSolidContacts({
    forEachThing: index.forEachNear,
    trunksNear: createTreeTrunks(options.treesInBox),
    ignores: thing =>
      props.has(thing) ||
      (thing.kind === 'trafficLight' && options.atCrossing(thing.box.cx, thing.box.cz, CROSSING_M)),
    onBreak(thing, blow, driven) {
      props.break(thing, blow);
      chips(thing.hit, blow.x, blow.z, blow.dx * blow.mps, blow.dz * blow.mps, blow.mps);
      if (!driven) return;
      options.onSmash?.();
      effects.shake(blow.mps * 0.6);
      dent(blow.x, blow.z, damageOf(blow.mps) * PROP_DENT);
    },
    onStop: (material, x, z, closing) =>
      knock(material === 'tree' ? 'tree' : 'wall', x, z, closing),
  });

  const standing: PropIndex['forEachNear'] = (x, z, reach, visit) =>
    index.forEachNear(x, z, reach, thing => {
      if (!props.has(thing)) visit(thing);
    });
  collision.setThings(standing);

  const bridges = createBridgeBreaks({
    scene,
    collision,
    railings: () => options.railings?.() ?? null,
    groundAt: roadAt,
  });

  const steam = (dt: number, { y }: { y: number }): void => {
    const { box } = me;
    // Out of the bonnet: the front end of the box.
    const reach = box.hu * 0.72;
    for (let n = damage.steam(dt); n > 0; n--)
      effects.steam(
        box.cx + box.ux * reach + (Math.random() - 0.5) * 0.6,
        y + 0.75,
        box.cz + box.uz * reach + (Math.random() - 0.5) * 0.6,
        damage.amount(),
      );
  };

  return {
    shot: dent,
    contacts: {
      begin(x, z, reach) {
        cars.begin(x, z, reach);
        solids.begin(x, z, reach);
      },
      resolve(at, car, dt) {
        readDriven(me, at, car);
        Object.assign(last, { x: me.x, z: me.z, vx: me.vx, vz: me.vz });
        cars.resolve(me, dt);
        solids.resolve(me, dt);
        const touched =
          me.x !== last.x || me.z !== last.z || me.vx !== last.vx || me.vz !== last.vz;
        if (touched) writeDriven(me, at, car);
      },
      wall: (x, z, _nx, _nz, into) => knock('wall', x, z, into),
      rails(broken, vx, vz) {
        bridges.smash(broken, vx, vz);
        const piece = broken[0]!;
        const mps = Math.hypot(vx, vz);
        chips('wall', piece.x, piece.z, vx, vz, mps);
        effects.shake(mps * 0.6);
        dent(piece.x, piece.z, damageOf(mps) * PROP_DENT);
        options.onSmash?.();
      },
      end() {
        cars.end();
        props.kick(me.box, me.vx, me.vz, terrainAt(me.x, me.z));
      },
    },
    forEachThing: standing,
    board(next, { length, width }) {
      mesh = next;
      me = createDrivenBody(length, width);
      damage.reset();
      options.dent(next, 0, 0, 0);
    },
    weigh(mass) {
      const { length, width } = me;
      setMass(me, mass ?? carMass(length, width), length, width);
      me.toll = mass ? Math.min(TOLL.most, Math.max(TOLL.least, PLAIN_MASS_KG / mass)) : 1;
    },
    update(dt, player, driving) {
      knockIn -= dt;
      shoved.update(dt, player);
      cars.tick(dt);
      if (driving && dt > 0) {
        const { vx, vz } = me;
        index.pump(player.x + vx * LOOK_AHEAD_S, player.z + vz * LOOK_AHEAD_S, INDEX_BUDGET_MS);
        steam(dt, player);
        // On foot too: fences stop whoever walks.
      } else index.pump(player.x, player.z, INDEX_BUDGET_MS);
      props.sync(index);
      props.update(dt, player);
      if (damage.update(dt) && mesh) options.dent(mesh, 0, 0, 0);
      bridges.update(dt, player);
      effects.update(dt);
    },
    forEachMovingCar: shoved.forEachMoving,
    forEachDisplaced: shoved.forEachDisplaced,
    state: () => ({
      damage: damage.amount(),
      things: index.count(),
      pending: index.pending(),
      slowestSliceMs: index.slowestMs(),
      slowestHitMs: props.slowestHitMs(),
      ...props.count(),
      pieces: props.pieces,
      near(x, z, reach) {
        const found: { kind: string; x: number; z: number; key: string }[] = [];
        index.forEachNear(x, z, reach, ({ kind, box, key }) =>
          found.push({ kind, x: box.cx, z: box.cz, key }),
        );
        return found;
      },
    }),
    dispose() {
      bridges.dispose();
      props.dispose();
      collision.setThings(null);
      index.clear();
      shoved.clear();
      effects.dispose();
    },
  };
}
