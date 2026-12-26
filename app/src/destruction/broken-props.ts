// Broken street furniture from the hit until it stands again: what lies around, what is missing in
// the tiles, and when it comes back.
import type { Scene } from '@babylonjs/core/scene';
import type { GroundBox } from '../drive/city-collision';
import { blocksPeople } from '../drive/fences';
import type { Quality } from '../render/quality-levels';
import type { CrashEffects } from './crash-effects';
import { createMeshStage } from './mesh-stage';
import { breakUp, type Blow } from './prop-bodies';
import type { PropKind } from './prop-families';
import type { DebrisBody, Place, Prop, PropStage } from './prop-stage';
import { stepRigidBody, throwBody } from './rigid-body';
import type { Walls } from './slide';

/** Bodies lying around at once; the oldest makes room. */
export const BODIES: Record<Quality, number> = { low: 16, medium: 48, high: 96 };
/** Width of the planks a fence falls into, m. */
const PLANK_M: Record<Quality, number> = { low: 1.6, medium: 0.8, high: 0.5 };
const STEP_S = 1 / 90;
/** A thing stands again after this long, s, out of view and this far from the player, m. */
const RESTORE_AFTER_S = 40;
const RESTORE_DISTANCE_M = 20;
/** Bodies further away than this are gone, m. */
const FORGET_BODIES_M = 220;
const CHECK_EVERY_S = 0.5;
/** Landings slower than this are silent, m/s. */
const LOUD_LANDING_MPS = 2.5;
/** The car sweeps aside what lies lower than this, m. */
const BUMPER_M = 1.4;
const KICK_MARGIN_M = 0.25;
/** Half a car and half a pole, m. */
const KICK_REACH_M = 9;
/** Points along the longest side of a body that the car can meet: a pole lies across the bonnet. */
const KICK_POINTS = [0, -0.5, 0.5, -0.95, 0.95];

/** What carries a light at night: when it falls, the light goes out. */
const LIT: ReadonlySet<PropKind> = new Set(['lamp', 'concretePole', 'trafficLight', 'shelter']);

/** The lamp `key` fell and its heads at these places went dark; null: it stands again. */
export type LampDown = (key: string, heads: readonly Place[] | null) => void;

interface Broken {
  thing: Prop;
  /** Seconds since it broke. */
  age: number;
}

export interface BrokenPropsOptions {
  scene: Scene;
  /** Who draws the town; without one its merged meshes do. */
  stage?: PropStage | undefined;
  quality: Quality;
  effects: CrashEffects;
  walls: Walls;
  /** Terrain, cheap; and the drawn road above it, dearer. */
  terrainAt(x: number, z: number): number;
  surfaceAt(x: number, z: number): number | null;
  inView(x: number, z: number): boolean;
  lampDown?: LampDown;
}

export interface BrokenProps {
  has(thing: Prop): boolean;
  break(thing: Prop, blow: Blow): void;
  /** A tile came (back): what is broken in it is taken out again. */
  welcome(things: readonly Prop[]): void;
  /** The car drives through what lies around. */
  kick(box: GroundBox, vx: number, vz: number, ground: number): void;
  update(dt: number, player: { x: number; z: number }): void;
  count(): { broken: number; bodies: number };
  /** Where the pieces are, for tests and scripted runs. */
  pieces(): (Place & { key: string; sleeping: boolean })[];
  /** The longest a hit has taken to break its thing up, ms. */
  slowestHitMs(): number;
  dispose(): void;
}

export function createBrokenProps(options: BrokenPropsOptions): BrokenProps {
  const { scene, quality, effects, terrainAt } = options;
  const stage: PropStage = options.stage ?? createMeshStage(scene);
  const broken = new Map<string, Broken>();
  let bodies: DebrisBody[] = [];
  let repack = false;
  let awake = false;
  let slowestHit = 0;
  let checkIn = CHECK_EVERY_S;
  /** Drawn ground above the terrain under the body that is being moved, m. */
  let lift = 0;
  const groundAt = (x: number, z: number): number => terrainAt(x, z) + lift;

  const drop = (gone: (body: DebrisBody) => boolean): void => {
    const left = bodies.filter(body => !gone(body));
    if (left.length === bodies.length) return;
    bodies = left;
    repack = true;
  };

  const takeOut = (thing: Prop): void => {
    stage.takeOut(thing);
    if (!LIT.has(thing.kind)) return;
    const { box, maxY } = thing;
    const heads = thing.kind === 'lamp' ? stage.lampHeads(thing) : [];
    options.lampDown?.(thing.key, heads.length ? heads : [{ x: box.cx, y: maxY, z: box.cz }]);
  };

  const restore = ({ thing }: Broken): void => {
    broken.delete(thing.key);
    options.walls.closeGap?.(thing.key);
    stage.putBack(thing);
    if (LIT.has(thing.kind)) options.lampDown?.(thing.key, null);
    drop(body => body.key === thing.key);
  };

  /** How far across the car its nearest point under the bumper line is; null when it is clear. */
  const underCar = (body: DebrisBody, box: GroundBox, ground: number): number | null => {
    const { r, hx, hy, hz } = body;
    const long = hx >= hy && hx >= hz ? 0 : hy >= hz ? 1 : 2;
    const half = Math.max(hx, hy, hz);
    for (const share of KICK_POINTS) {
      const reach = half * share;
      if (body.y + r[3 + long]! * reach > ground + BUMPER_M) continue;
      const dx = body.x + r[long]! * reach - box.cx;
      const dz = body.z + r[6 + long]! * reach - box.cz;
      const across = dx * box.vx + dz * box.vz;
      const inside =
        Math.abs(dx * box.ux + dz * box.uz) <= box.hu + KICK_MARGIN_M &&
        Math.abs(across) <= box.hv + KICK_MARGIN_M;
      if (inside) return across;
    }
    return null;
  };

  const hitWall = (body: DebrisBody): void => {
    if (Math.hypot(body.vx, body.vz) < 1) return;
    const free = options.walls.collideCircle(body.x, body.z, 0.25, undefined, true);
    if (!free.hit) return;
    body.x = free.x;
    body.z = free.z;
    body.vx *= -0.3;
    body.vz *= -0.3;
  };

  const move = (body: DebrisBody, dt: number): void => {
    const terrain = terrainAt(body.x, body.z);
    lift = (options.surfaceAt(body.x, body.z) ?? terrain) - terrain;
    const steps = Math.ceil(dt / STEP_S);
    let landed = 0;
    for (let i = 0; i < steps; i++) {
      stepRigidBody(body, dt / steps, groundAt);
      landed = Math.max(landed, body.landed);
    }
    hitWall(body);
    if (landed < LOUD_LANDING_MPS) return;
    effects.dust(body.x, groundAt(body.x, body.z), body.z, landed / 10);
    effects.sound('thud', landed / 14);
  };

  return {
    has: thing => broken.has(thing.key),
    break(thing, blow) {
      const started = performance.now();
      broken.set(thing.key, { thing, age: 0 });
      if (blocksPeople(thing)) options.walls.openGap?.(thing.key, thing.box);
      bodies.push(...breakUp(thing, stage.read(thing), blow, PLANK_M[quality]));
      if (bodies.length > BODIES[quality]) bodies = bodies.slice(-BODIES[quality]);
      repack = true;
      awake = true;
      takeOut(thing);
      slowestHit = Math.max(slowestHit, performance.now() - started);
      if (!stage.wired(thing)) return;
      const { cx, cz } = thing.box;
      effects.zap(cx, thing.maxY, cz, groundAt(cx, cz));
    },
    welcome(things) {
      if (!broken.size) return;
      for (const thing of things) {
        const known = broken.get(thing.key);
        if (!known) continue;
        known.thing = thing;
        takeOut(thing);
      }
    },
    kick(box, vx, vz, ground) {
      const mps = Math.hypot(vx, vz);
      if (mps < 1) return;
      for (const body of bodies) {
        if (Math.hypot(body.x - box.cx, body.z - box.cz) > KICK_REACH_M) continue;
        if (Math.hypot(body.vx, body.vz) > mps * 0.7) continue;
        const across = underCar(body, box, ground);
        if (across === null) continue;
        const aside = Math.sign(across || 1) * mps * 0.25;
        throwBody(body, vx * 1.1 + box.vx * aside, 1.5 + mps * 0.08, vz * 1.1 + box.vz * aside);
        awake = true;
      }
    },
    update(dt, player) {
      if (dt > 0 && awake) {
        awake = false;
        for (const body of bodies) {
          if (body.sleeping) continue;
          move(body, dt);
          awake ||= !body.sleeping;
        }
        stage.draw(bodies, repack);
        repack = false;
      }
      for (const entry of broken.values()) entry.age += dt;
      if ((checkIn -= dt) <= 0) {
        checkIn = CHECK_EVERY_S;
        drop(({ x, z }) => Math.hypot(x - player.x, z - player.z) > FORGET_BODIES_M);
        for (const entry of [...broken.values()]) {
          const { cx, cz } = entry.thing.box;
          const away = Math.hypot(cx - player.x, cz - player.z);
          if (entry.age < RESTORE_AFTER_S || away < RESTORE_DISTANCE_M) continue;
          if (!options.inView(cx, cz)) restore(entry);
        }
        if (repack) stage.draw(bodies, true);
        repack = false;
      }
      stage.flush();
    },
    pieces: () => bodies.map(({ x, y, z, key, sleeping }) => ({ x, y, z, key, sleeping })),
    slowestHitMs: () => slowestHit,
    count: () => ({ broken: broken.size, bodies: bodies.length }),
    dispose() {
      for (const entry of [...broken.values()]) restore(entry);
      stage.flush();
      bodies = [];
      stage.dispose();
    },
  };
}
