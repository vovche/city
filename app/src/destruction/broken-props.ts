// Broken street furniture from the hit until it stands again: what lies around, what is missing in
// the tiles, and when it comes back.
import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { GroundBox } from '../drive/city-collision';
import type { Quality } from '../render/quality-levels';
import type { CrashEffects } from './crash-effects';
import { createDebrisMeshes, type DebrisBody } from './debris';
import { createPieceSwitch } from './piece-switch';
import { breakUp, type Blow } from './prop-bodies';
import type { PropObject } from './prop-objects';
import { stepRigidBody, throwBody } from './rigid-body';
import type { Walls } from './slide';

/** Bodies lying around at once; the oldest makes room. */
const BODIES: Record<Quality, number> = { low: 16, medium: 48, high: 96 };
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

/** The generator draws every lamp head as a small box of this material. */
const LAMP_HEAD = 'lamp_head';

/** The lamp `key` fell and its heads at these places went dark; null: it stands again. */
export type LampDown = (
  key: string,
  heads: readonly { x: number; y: number; z: number }[] | null,
) => void;

interface Broken {
  thing: PropObject<Mesh>;
  /** Seconds since it broke. */
  age: number;
}

export interface BrokenPropsOptions {
  scene: Scene;
  quality: Quality;
  effects: CrashEffects;
  walls: Walls;
  /** Terrain, cheap; and the drawn road above it, dearer. */
  terrainAt(x: number, z: number): number;
  surfaceAt(x: number, z: number): number | null;
  inView(x: number, z: number): boolean;
  lampDown?: LampDown;
}

/** Middles of the shining parts of a lamp, in the world. */
const headsOf = ({ parts }: PropObject<Mesh>): { x: number; y: number; z: number }[] =>
  parts
    .filter(({ source }) => source.material === LAMP_HEAD)
    .map(({ piece }) => ({
      x: (piece.minX + piece.maxX) / 2,
      y: (piece.minY + piece.maxY) / 2,
      z: (piece.minZ + piece.maxZ) / 2,
    }));

export interface BrokenProps {
  has(thing: PropObject<Mesh>): boolean;
  break(thing: PropObject<Mesh>, blow: Blow): void;
  /** A tile came (back): what is broken in it is taken out again. */
  welcome(things: readonly PropObject<Mesh>[]): void;
  /** The car drives through what lies around. */
  kick(box: GroundBox, vx: number, vz: number, ground: number): void;
  update(dt: number, player: { x: number; z: number }): void;
  count(): { broken: number; bodies: number };
  dispose(): void;
}

export function createBrokenProps(options: BrokenPropsOptions): BrokenProps {
  const { scene, quality, effects, terrainAt } = options;
  const pieces = createPieceSwitch(scene);
  const meshes = createDebrisMeshes(scene);
  const broken = new Map<string, Broken>();
  let bodies: DebrisBody[] = [];
  let repack = false;
  let awake = false;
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

  const takeOut = (thing: PropObject<Mesh>): void => {
    for (const part of [...thing.parts, ...thing.wires]) pieces.hide(part);
    if (thing.kind === 'lamp') options.lampDown?.(thing.key, headsOf(thing));
  };

  const restore = ({ thing }: Broken): void => {
    broken.delete(thing.key);
    for (const part of [...thing.parts, ...thing.wires]) pieces.show(part);
    if (thing.kind === 'lamp') options.lampDown?.(thing.key, null);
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
      broken.set(thing.key, { thing, age: 0 });
      bodies.push(...breakUp(thing, blow, PLANK_M[quality]));
      if (bodies.length > BODIES[quality]) bodies = bodies.slice(-BODIES[quality]);
      repack = true;
      awake = true;
      takeOut(thing);
      if (!thing.wires.length) return;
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
        meshes.draw(bodies, repack);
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
        if (repack) meshes.draw(bodies, true);
        repack = false;
      }
      pieces.flush();
    },
    count: () => ({ broken: broken.size, bodies: bodies.length }),
    dispose() {
      for (const entry of [...broken.values()]) restore(entry);
      pieces.flush();
      bodies = [];
      meshes.dispose();
    },
  };
}
