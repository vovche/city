// Turns a thing that was hit into flying bodies: a pole tips over whole, a sign is thrown, a fence
// panel falls into planks. Pure arrays and numbers.
import { PROP_FEEL } from './prop-families';
import type { DebrisBody, Prop, Shard } from './prop-stage';
import { createRigidBody } from './rigid-body';
import { localise, sliceShard } from './shards';

/** Planks of one panel at most. */
const MAX_PLANKS = 12;
/** Planks closer than this to the bumper fly, the others only fall over, m. */
const THROW_REACH_M = 1.5;
/** Only its inertia against the ground counts, so one mass fits all, kg. */
const BODY_MASS_KG = 20;
const LIFT_M = 0.12;
/** Speed of a wall of a kiosk that falls outwards, m/s. */
const WALL_MPS = 1.2;

/** How the car went through: unit direction of its travel, its speed and the contact point. */
export interface Blow {
  dx: number;
  dz: number;
  mps: number;
  x: number;
  z: number;
}

const random = (spread: number): number => (Math.random() * 2 - 1) * spread;

function createBody(shards: readonly Shard[], { key, box }: Prop): DebrisBody | null {
  const place = localise(
    shards.map(shard => shard.vertices),
    box.ux,
    box.uz,
  );
  if (!place) return null;
  const at = { x: place.x, y: place.y + LIFT_M, z: place.z };
  const body = createRigidBody(at, place.half, box.ux, box.uz, BODY_MASS_KG);
  return Object.assign(body, {
    key,
    shards: shards
      .filter(({ vertices }) => vertices.length)
      .map(({ of, vertices }) => ({ of, vertices: new Float32Array(vertices) })),
  });
}

/** Spin about the horizontal axis that turns the top the way of the blow, rad/s. */
function spin(body: DebrisBody, { dx, dz }: Blow, radps: number): void {
  body.wx = dz * radps;
  body.wz = -dx * radps;
}

/** Ahead of the car and falling away from it, so the car does not drive through it at once. */
function tip(body: DebrisBody, blow: Blow): void {
  body.vx = blow.dx * blow.mps;
  body.vz = blow.dz * blow.mps;
  body.vy = 2.2;
  spin(body, blow, 1.1 + blow.mps * 0.03);
  body.wy = random(0.3);
}

function fling(body: DebrisBody, blow: Blow, share: number): void {
  body.vx = blow.dx * blow.mps * share + random(1.2);
  body.vz = blow.dz * blow.mps * share + random(1.2);
  body.vy = 1.6 + blow.mps * 0.16 * (0.5 + Math.random());
  spin(body, blow, 1 + blow.mps * 0.22 * Math.random());
  body.wy = random(2.5);
}

/** Cuts all parts at the same places along the thing: a plank keeps its piece of the plinth. */
function planks(thing: Prop, parts: readonly Shard[], plankM: number): DebrisBody[] {
  const { box } = thing;
  const count = Math.min(MAX_PLANKS, Math.max(1, Math.round((box.hu * 2) / plankM)));
  const from = box.cx * box.ux + box.cz * box.uz - box.hu;
  const cuts = Array.from({ length: count - 1 }, (_, i) => from + ((i + 1) * box.hu * 2) / count);
  const slices = parts.map(({ of, vertices }) => ({
    of,
    pieces: sliceShard(vertices, box.ux, box.uz, cuts),
  }));
  const bodies: DebrisBody[] = [];
  for (let i = 0; i < count; i++) {
    const body = createBody(
      slices.map(({ of, pieces }) => ({ of, vertices: pieces[i]! })),
      thing,
    );
    if (body) bodies.push(body);
  }
  return bodies;
}

/**
 * A wall of a kiosk that nobody hit falls outwards: pushed along itself it would stay upright on its
 * edge. False for the wall in front of the car and for the roof.
 */
function topple(body: DebrisBody, { box }: Prop, blow: Blow): boolean {
  const x = body.x - box.cx;
  const z = body.z - box.cz;
  const out = Math.hypot(x, z);
  if (out < 0.5 || (x * blow.dx + z * blow.dz) / out < -0.7) return false;
  const push = { ...blow, dx: x / out, dz: z / out };
  body.vx = push.dx * WALL_MPS + blow.dx * blow.mps * 0.15;
  body.vz = push.dz * WALL_MPS + blow.dz * blow.mps * 0.15;
  body.vy = 0.6;
  spin(body, push, 1.6 + Math.random() * 0.8);
  return true;
}

/** `parts`: the shards of the thing in the world, one per part. */
export function breakUp(
  thing: Prop,
  parts: readonly Shard[],
  blow: Blow,
  plankM: number,
): DebrisBody[] {
  const { falls } = PROP_FEEL[thing.kind];
  if (falls !== 'apart') {
    const body = createBody(parts, thing);
    if (!body) return [];
    if (falls === 'tip') tip(body, blow);
    else fling(body, blow, 0.75);
    return [body];
  }
  const bodies =
    thing.kind === 'shelter' || thing.kind === 'kiosk'
      ? parts.flatMap(part => createBody([part], thing) ?? [])
      : planks(thing, parts, plankM);
  for (const body of bodies) {
    const away = Math.hypot(body.x - blow.x, body.z - blow.z);
    if (thing.kind === 'kiosk' && topple(body, thing, blow)) continue;
    if (away < THROW_REACH_M) fling(body, blow, 0.45 + Math.random() * 0.45);
    else {
      body.vy = 0.6;
      spin(body, blow, 0.9 + Math.random() * 0.8);
    }
  }
  return bodies;
}
