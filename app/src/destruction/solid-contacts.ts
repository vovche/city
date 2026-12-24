// The driven car against things that stand: street furniture that breaks when it is hit hard
// enough and trees that never do. Slow contacts push the car out.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { GroundBox } from '../drive/city-collision';
import { boxContact, createContact } from './box-contact';
import { moveBody, type DrivenBody } from './driven-body';
import { exchangeMomentum, type CrashBody } from './impulse';
import type { Blow } from './prop-bodies';
import { PROP_FEEL } from './prop-families';
import type { PropObject } from './prop-objects';

/** A car that keeps pushing for this long gets through: nobody stays locked in a yard, s. */
const PUSH_THROUGH_S = 0.7;
/** The push is forgotten this much slower than it grew. */
const PUSH_FADE = 0.3;
/** The car keeps at least this share of its speed when something breaks. */
const LEAST_KEPT = 0.55;
/** A shoved car slower than this breaks nothing any more, m/s. */
const SWEEP_MPS = 1.2;
/** Slower than this a tree is only touched, m/s. */
const TREE_HIT_MPS = 1.5;

export interface Trunk {
  readonly box: GroundBox;
}

export interface SolidContactsOptions {
  forEachThing(x: number, z: number, reach: number, visit: (thing: PropObject<Mesh>) => void): void;
  trunksNear(x: number, z: number, reach: number): readonly Trunk[];
  /** Broken already, or to be left alone (the signals of a level crossing). */
  ignores(thing: PropObject<Mesh>): boolean;
  /** `driven` = the player's car went through, not one it shoved. */
  onBreak(thing: PropObject<Mesh>, blow: Blow, driven: boolean): void;
  /** The car ran into something that stayed. */
  onStop(material: 'tree' | 'prop', x: number, z: number, closing: number): void;
}

/** A shoved car without a driver. */
type Slider = CrashBody & { readonly box: Readonly<GroundBox>; readonly length: number };

export interface SolidContacts {
  begin(x: number, z: number, reach: number): void;
  resolve(me: DrivenBody, dt: number): void;
  /** A shoved car takes the fence with it when it is fast enough. */
  sweep(car: Slider): void;
}

const WALL: CrashBody = {
  x: 0,
  z: 0,
  vx: 0,
  vz: 0,
  spin: 0,
  invMass: 0,
  invInertia: 0,
};

export function createSolidContacts(options: SolidContactsOptions): SolidContacts {
  const contact = createContact();
  const things: PropObject<Mesh>[] = [];
  let trunks: readonly Trunk[] = [];
  let pushed: { key: string; seconds: number } | null = null;

  const add = (thing: PropObject<Mesh>): void => {
    if (!options.ignores(thing)) things.push(thing);
  };

  /** Stops the car at the contact; returns the speed it had into it, m/s. */
  const stop = (me: DrivenBody): number => {
    const closing = exchangeMomentum(me, WALL, contact);
    moveBody(me, me.x + contact.nx * contact.depth, me.z + contact.nz * contact.depth);
    return closing;
  };

  const goThrough = (me: CrashBody, thing: PropObject<Mesh>, driven = true): void => {
    const mps = Math.hypot(me.vx, me.vz);
    const dx = mps > 0.1 ? me.vx / mps : -contact.nx;
    const dz = mps > 0.1 ? me.vz / mps : -contact.nz;
    options.onBreak(thing, { dx, dz, mps, x: contact.x, z: contact.z }, driven);
    const kept = Math.max(LEAST_KEPT, 1 - PROP_FEEL[thing.kind].loseMps / Math.max(mps, 0.1));
    me.vx *= kept;
    me.vz *= kept;
  };

  const meet = (me: DrivenBody, thing: PropObject<Mesh>, dt: number): boolean => {
    const { breakMps } = PROP_FEEL[thing.kind];
    const into = -(me.vx * contact.nx + me.vz * contact.nz);
    if (into >= breakMps) {
      goThrough(me, thing);
      return true;
    }
    const closing = stop(me);
    if (closing <= 0) return false;
    if (pushed?.key !== thing.key) pushed = { key: thing.key, seconds: 0 };
    pushed.seconds += dt * (1 + PUSH_FADE);
    if (closing > 1) options.onStop('prop', contact.x, contact.z, closing);
    if (pushed.seconds < PUSH_THROUGH_S) return false;
    pushed = null;
    goThrough(me, thing);
    return true;
  };

  return {
    sweep(car) {
      if (Math.hypot(car.vx, car.vz) < SWEEP_MPS) return;
      const hit: PropObject<Mesh>[] = [];
      options.forEachThing(car.x, car.z, car.length, thing => {
        if (!options.ignores(thing) && Math.hypot(car.vx, car.vz) >= PROP_FEEL[thing.kind].breakMps)
          hit.push(thing);
      });
      for (const thing of hit)
        if (boxContact(car.box, thing.box, car.vx, car.vz, contact)) goThrough(car, thing, false);
    },
    begin(x, z, reach) {
      things.length = 0;
      options.forEachThing(x, z, reach + 3.5, add);
      trunks = options.trunksNear(x, z, reach + 3.5);
    },
    resolve(me, dt) {
      if (pushed && (pushed.seconds -= dt * PUSH_FADE) <= 0) pushed = null;
      for (let i = things.length - 1; i >= 0; i--) {
        const thing = things[i]!;
        if (!boxContact(me.box, thing.box, me.vx, me.vz, contact)) continue;
        if (meet(me, thing, dt)) things.splice(i, 1);
      }
      for (const { box } of trunks) {
        if (!boxContact(me.box, box, me.vx, me.vz, contact)) continue;
        const closing = stop(me);
        if (closing > TREE_HIT_MPS) options.onStop('tree', contact.x, contact.z, closing);
      }
    },
  };
}
