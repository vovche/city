// Pigeons on Успенська площа and hens in the yards of private houses: which of them live now, what
// they see of the player and the traffic, and how they sound. The behaviour is in nature/birds.
import { listener, shelter } from '../audio/listener';
import type { Voice } from '../audio/synth';
import type { MovingBody } from '../drive/impact-geometry';
import type { Bird, Ground, Spot } from '../nature/birds/bird';
import type { Threat } from '../nature/birds/danger';
import { coopOf, createHenYard, type Coop, type HenYard } from '../nature/birds/hens';
import { createFlock, type Flock } from '../nature/birds/pigeons';
import { USPENSKA } from '../nature/birds/squares';
import { AT_HOME } from './town';
import { clatter, cluck, coo, crow } from '../nature/birds/voices';
import { SHELTERS } from '../nature/mix';
import { MORNING_S } from '../nature/sound';
import { createBirdLayer } from '../render/city/birds/bird-layer';
import { GROUND_KIND, type GroundKind } from '../render/city/ground-kinds';
import type { GroundMap } from '../render/city/ground-map/ground-map';
import type { Plot } from '../render/city/ground-map/plan-types';
import type { Quality } from '../render/quality-levels';
import { weatherNow } from '../weather/state';
import { drivenSize } from './driving';
import type { PageCity } from './page-city';
import type { Session } from './session';

/** Birds at once, those of them in the flock, and the end of sight, m. */
export const BIRDS: Readonly<Record<Quality, { most: number; flock: number; reach: number }>> = {
  low: { most: 8, flock: 6, reach: 50 },
  medium: { most: 16, flock: 10, reach: 70 },
  high: { most: 24, flock: 14, reach: 90 },
};
/** The lists of yards are looked through this often, s. */
const LOOK_S = 0.5;
/** While a place loads after the start or a jump, birds may simply be there, s. */
const ARRIVAL_S = 8;
/** Its fences, sheds and yards may arrive this much later, s. */
const LOADING_S = 60;
const JUMP_M = 60;
/** Room a bird needs, m. */
const ROOM_M = 0.22;
/** What moves farther away than this frightens nobody, m. */
const THREATS_M = 130;
const NOT_FOR_BIRDS: ReadonlySet<GroundKind> = new Set([
  GROUND_KIND.none,
  GROUND_KIND.asphalt,
  GROUND_KIND.track,
  GROUND_KIND.bank,
]);

/** The cock is heard this far, m, and crows at most once in so many seconds. */
const CROW_REACH_M = 120;
export const CROW_EVERY_S = 65;
const CROW_GAIN = 0.11;
const NEAR_VOICE_M = 16;
const FRIGHT_EVERY_S = 2.5;

export interface Birds {
  /** `moving`: the vehicles that moved in this frame. */
  update(dt: number, moving?: readonly MovingBody[]): void;
  /** Draws none until the next update. */
  hide(): void;
}

export function startBirds(s: Session, city: PageCity, groundMap: GroundMap): void {
  if (s.params.mode === 'build' || s.params.benchmark) return;
  // `?zpOff=birds`: the town without them, to measure what they cost.
  if (new URLSearchParams(location.search).get('zpOff')?.split(',').includes('birds')) return;
  const level = BIRDS[city.quality];
  const layer = createBirdLayer(city.renderer.context, level.most, level.reach);
  city.renderer.add(layer);

  const { random } = Math;
  const coops = new WeakMap<Plot, Coop | null>();
  /** When a yard became known, s of `sinceArrival`. */
  const knownAt = new WeakMap<Plot, number>();
  const yards = new Map<Plot, { coop: Coop; yard: HenYard }>();
  const shown: Bird[] = [];
  let flock: Flock | null = null;
  let threats: Threat[] = [];
  let untilLook = 0;
  let sinceArrival = 0;
  let dayAge = 0;
  let untilCrow = 5 + random() * 6;
  let untilTalk = 4;
  /** One shriek or clatter for all that start together. */
  let untilFright = 0;
  let nearestCock: Spot | null = null;
  const eye = { x: Infinity, y: 0, z: Infinity };
  const hunter = { x: 0, z: 0, known: false };

  const town = (fences: boolean): Ground => ({
    heightAt: (x, z) => s.surfaceIndex.heightAt(x, z),
    free: (x, z) =>
      !NOT_FOR_BIRDS.has(city.kindAt(x, z)) &&
      !!s.collision?.isClear(x, z, ROOM_M) &&
      !(fences && s.collision.fenced(x, z, ROOM_M)),
  });
  const square = town(false);
  const yardGround = town(true);

  const coop = (plot: Plot): Coop | null => {
    let known = coops.get(plot);
    if (known === undefined) {
      coops.set(plot, (known = coopOf(plot)));
      knownAt.set(plot, sinceArrival);
    }
    return known;
  };

  /** Nobody sees a bird appear there or vanish. */
  function unseen({ x, z }: Spot): boolean {
    const far = Math.hypot(x - eye.x, z - eye.z);
    if (far > level.reach) return true;
    const matrix = s.scene.activeCamera?.getWorldMatrix().m;
    if (!matrix) return true;
    // Row 2 is the axis of view; which way along it the camera looks depends on the handedness.
    const ahead = s.scene.useRightHandedSystem ? -1 : 1;
    const along = ((x - eye.x) * matrix[8]! + (z - eye.z) * matrix[10]!) * ahead;
    return far > 10 && along < -4;
  }

  function look(night: boolean): void {
    const fresh = sinceArrival < ARRIVAL_S;
    const loading = sinceArrival < LOADING_S;
    /** Its plan came only now, while the player already stood there. */
    const late = (plot: Plot): boolean => {
      const age = sinceArrival - (knownAt.get(plot) ?? Infinity);
      return loading && age >= 0 && age < ARRIVAL_S;
    };
    const toSquare = AT_HOME ? Math.hypot(USPENSKA.x - eye.x, USPENSKA.z - eye.z) : Infinity;
    if (flock && (toSquare > level.reach + 45 || (night && fresh) || flock.gone())) flock = null;
    else if (!flock && !night && toSquare < level.reach + 40) {
      const arriving = !fresh && !USPENSKA.spots.every(unseen);
      flock = createFlock(USPENSKA, square, level.flock, arriving, random, eye);
    }

    for (const [plot, { coop: at, yard }] of yards) {
      const far = Math.hypot(at.x - eye.x, at.z - eye.z);
      const free = fresh || unseen(at);
      // Sheds and fences arrive after the hens: none stays in one, even before the eyes of the player.
      const stuck = (loading || free) && !yard.rehome();
      if (far > level.reach + 12 || stuck || (night && free)) yards.delete(plot);
    }
    nearestCock = null;
    if (night) return;
    const near = groundMap
      .plotsNear(eye.x, eye.z, CROW_REACH_M)
      .flatMap(plot => {
        const at = coop(plot);
        return at ? [{ plot, at, far: Math.hypot(at.x - eye.x, at.z - eye.z) }] : [];
      })
      .sort((a, b) => a.far - b.far);
    nearestCock = near.find(({ at }) => at.cock)?.at ?? null;
    let free = level.most - (flock?.birds.length ?? 0);
    for (const { yard } of yards.values()) free -= yard.birds.length;
    for (const { plot, at, far } of near) {
      if (far > level.reach + 8) break;
      if (yards.has(plot) || !(fresh || late(plot) || unseen(at))) continue;
      // While yards still arrive, the near ones go before the far ones.
      const beyond = loading
        ? near.flatMap(other => (other.far > far && yards.has(other.plot) ? [other.plot] : []))
        : [];
      const taken = beyond.reduce((sum, other) => sum + yards.get(other)!.yard.birds.length, 0);
      if (free + taken < 2) break;
      const yard = createHenYard(at, yardGround, free + taken, random);
      if (!yard) continue;
      yards.set(plot, { coop: at, yard });
      free -= yard.birds.length;
      while (free < 0) {
        const last = beyond.pop()!;
        free += yards.get(last)!.yard.birds.length;
        yards.delete(last);
      }
    }
  }

  function person(at: { x: number; y: number; z: number }, dt: number): void {
    const moved = hunter.known && dt > 0;
    const vx = moved ? (at.x - hunter.x) / dt : 0;
    const vz = moved ? (at.z - hunter.z) / dt : 0;
    const real = Math.hypot(vx, vz) < 30;
    const { x, y, z } = at;
    threats.push({ x, y, z, vx: real ? vx : 0, vz: real ? vz : 0, car: null, hunter: true });
    Object.assign(hunter, { x, z, known: true });
  }

  function see(dt: number, moving: readonly MovingBody[]): void {
    threats = [];
    const car = (
      { x, y, z, yaw }: { x: number; y: number; z: number; yaw: number },
      vx: number,
      vz: number,
      size: { length: number; width: number; height?: number },
      own = false,
    ): void => {
      if (Math.hypot(x - eye.x, z - eye.z) > THREATS_M) return;
      const { length, width, height = 1.8 } = size;
      const body = { yaw, halfLength: length / 2, halfWidth: width / 2, height };
      threats.push({ x, y, z, vx, vz, car: body, hunter: own });
    };
    if (s.driveActive && s.drive) {
      const pose = s.drive.pose();
      const { yaw, speed } = pose;
      car(pose, -Math.sin(yaw) * speed, -Math.cos(yaw) * speed, drivenSize(s), true);
      hunter.known = false;
    } else if (s.walk && s.current) person(s.current, dt);
    if (dt > 0)
      for (const { from, to, length, width, height, localDriver } of moving)
        if (!localDriver)
          car(to, (to.x - from.x) / dt, (to.z - from.z) / dt, { length, width, height });
    for (const { to, vx, vz, length, width } of s.friends?.roadCars() ?? [])
      car(to, vx, vz, { length, width });
    for (const { x, y, z } of s.pedestrians?.people() ?? [])
      if (Math.hypot(x - eye.x, z - eye.z) < THREATS_M)
        threats.push({ x, y, z, vx: 0, vz: 0, car: null, hunter: false });
  }

  function sound(name: string, at: Spot, reach: number, gain: number, make: (v: Voice) => void) {
    const ear = listener(s);
    if (!ear) return;
    const far = Math.hypot(
      at.x - ear.x,
      at.z - ear.z,
      ear.y - (square.heightAt(at.x, at.z) ?? ear.y),
    );
    const { gain: through, lowpassHz } = SHELTERS[shelter(s)];
    const level = gain * through * Math.max(0, 1 - far / reach) ** 1.5;
    if (level < 0.002) return;
    s.audio.play({ sound: name, gain: level }, v => {
      const muffle = v.ctx.createBiquadFilter();
      muffle.type = 'lowpass';
      // Far voices lose their edge.
      muffle.frequency.value = Math.min(lowpassHz, 9000 / (1 + far / 30));
      muffle.connect(v.out);
      make({ ...v, out: muffle });
    });
  }

  function speak(dt: number): void {
    dayAge = s.params.time === 'day' ? dayAge + dt : 0;
    untilCrow -= dt;
    untilTalk -= dt;
    untilFright -= dt;
    if (untilCrow <= 0 && nearestCock && dayAge > 0 && dayAge < MORNING_S) {
      if (weatherNow.kind !== 'rain')
        sound('cock', nearestCock, CROW_REACH_M, CROW_GAIN, v => crow(v, random));
      untilCrow = CROW_EVERY_S + random() * 50;
    }
    if (untilTalk > 0) return;
    untilTalk = 3 + random() * 7;
    const near = shown.filter(
      b => !b.flying && Math.hypot(b.x - eye.x, b.z - eye.z) < NEAR_VOICE_M,
    );
    const bird = near[Math.floor(random() * near.length)];
    if (bird?.kind === 'pigeon') sound('pigeon', bird, NEAR_VOICE_M, 0.05, v => coo(v, random));
    else if (bird) sound('hen', bird, NEAR_VOICE_M, 0.05, v => cluck(v, random, false));
  }

  const probe = () => ({
    birds: shown,
    threats: threats.length,
    yards: yards.size,
    flock: !!flock,
  });
  const page = window as Window & { __birds?: typeof probe };
  page.__birds = probe;
  s.onDispose(() => {
    if (page.__birds === probe) delete page.__birds;
    s.birds = null;
  });

  s.birds = {
    update(dt, moving = []) {
      const at = s.scene.activeCamera?.globalPosition;
      if (!at || !s.collision) return;
      sinceArrival =
        Math.hypot(at.x - eye.x, at.z - eye.z) > JUMP_M ? 0 : Math.min(sinceArrival + dt, 1e6);
      Object.assign(eye, { x: at.x, y: at.y, z: at.z });
      const night = s.params.time === 'night';
      untilLook -= dt;
      if (untilLook <= 0 || sinceArrival === 0) {
        untilLook = LOOK_S;
        look(night);
      }
      shown.length = 0;
      if (flock || yards.size) see(dt, moving);
      if (flock) {
        if (flock.update(dt, threats, night)) {
          const from = flock.birds.find(b => b.flying);
          if (from && untilFright <= 0) {
            untilFright = FRIGHT_EVERY_S;
            sound('wings', from, 45, 0.09, v => clatter(v, random));
          }
        }
        shown.push(...flock.birds);
      }
      for (const { yard } of yards.values()) {
        if (yard.update(dt, threats) && untilFright <= 0) {
          untilFright = FRIGHT_EVERY_S;
          sound('hen', yard.birds[0]!, 30, 0.07, v => cluck(v, random, true));
        }
        shown.push(...yard.birds);
      }
      layer.show(shown);
      speak(dt);
    },
    hide: () => layer.show([]),
  };
}
