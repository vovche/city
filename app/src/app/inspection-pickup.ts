import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { noiseBurst, tone } from '../audio/synth';
import { toCar, toWorld, wayRound } from '../drive/car-entry';
import { BOARD_S, type IntakeStep } from '../inspection/intake';
import {
  offset,
  range,
  VAN_LENGTH_M,
  VAN_WIDTH_M,
  type Heading,
  type Place,
} from '../inspection/roadside';
import { vanMotor } from './inspection-motor';
import { type install, VAN_ID } from './inspection-road';
import { policeMotor } from './police-motor';
import type { Session } from './session';
import { wetAt } from './wet';

const DOOR_M = 3.71;
const WALK_MPS = 1.83;
const TRAVEL_MPS = 6;
const smooth = (time: number) => {
  const t = Math.max(0, Math.min(1, time));
  return t * t * (3 - 2 * t);
};

function latch(s: Session, closing: boolean) {
  s.audio.play({ sound: 'van-latch', gain: closing ? 0.27 : 0.16 }, v => {
    noiseBurst(v, { filter: 'bandpass', fromHz: 3350, toHz: 1184, seconds: 0.085, gain: 0.62 });
    tone(v, { fromHz: closing ? 139 : 213, toHz: 52, seconds: 0.216, gain: 0.55, at: 0.04 });
    noiseBurst(v, {
      filter: 'lowpass',
      fromHz: 1123,
      toHz: 178,
      seconds: 0.19,
      gain: 0.8,
      at: 0.045,
    });
  });
}

export function pickup(s: Session, unit: NonNullable<ReturnType<typeof install>>, cut: () => void) {
  const { officer, view, post, collision } = unit;
  const { van } = post;
  const walker = s.walker!;
  const from = walker.get();
  const wet = wetAt(s);
  const target = { x: 0, z: DOOR_M };
  const door = toWorld(van, target);
  const way = wayRound(
    toCar(van, from),
    target,
    { halfLength: VAN_LENGTH_M / 2, halfWidth: VAN_WIDTH_M / 2 },
    at => {
      const { x, z } = toWorld(van, at);
      return !wet(x, z) && !collision.fenced(x, z, 0.29) && collision.isClear(x, z, 0.29, VAN_ID);
    },
  )?.map(p => toWorld(van, p));
  const eye = new Vector3(),
    aim = new Vector3();
  const destination = offset(van, -3.36, 31);
  const ports = policeMotor(s, wet, () => null);
  let vehicle: ReturnType<typeof vanMotor> | null = null;
  let opening = 0,
    loaded = false;
  unit.openRoad();

  function watch(at: Place, back: number, side: number, height: number, dt: number) {
    const p = offset(at, side, -back);
    const blend = eye.y === 0 ? 1 : 1 - Math.exp(-dt * 6.7);
    eye.x += (p.x - eye.x) * blend;
    eye.y += (at.y + height - eye.y) * blend;
    eye.z += (p.z - eye.z) * blend;
    aim.set(at.x, at.y + 0.99, at.z);
    s.playerCamera.setScene({ eye, aim });
  }
  function put(at: Heading) {
    walker.place(at.x, at.z, at.yaw);
    s.snapToWalker();
  }
  function walk(dt: number) {
    const actor = walker.get();
    const next = way?.[0];
    if (!next) return;
    const far = range(actor, next);
    const d = Math.min(1, (dt * WALK_MPS) / (far || 1));
    const yaw = Math.atan2(actor.x - next.x, actor.z - next.z);
    const place = { x: actor.x + (next.x - actor.x) * d, z: actor.z + (next.z - actor.z) * d, yaw };
    put(place);
    if (far < 0.1) way!.shift();
  }

  return {
    step(phase: IntakeStep, t: number, dt: number) {
      unit.clock += dt;
      unit.patrol?.flash(unit.clock);
      view.release(dt);
      view.display(unit.clock, (s.dayCycle?.state().time ?? s.params.time) !== 'day', null, null);
      const actor = walker.get();
      const gap = range(actor, door);
      if (phase === 'caught') {
        officer.stand(actor.x, actor.z, dt);
        officer.act('stop', t);
        watch(
          { ...actor, x: (actor.x + officer.x) / 2, z: (actor.z + officer.z) / 2, yaw: van.yaw },
          0.74,
          -3.72,
          1.68,
          dt,
        );
      } else if (phase === 'escort') {
        walk(dt);
        const guard = gap < 2.49 ? offset(van, 1.32, -3.89) : offset(actor, 0.82, -0.47);
        officer.act(null, 0);
        if (range(officer, guard) > 0.26) officer.walkTo(guard.x, guard.z, 2.19, dt);
        else officer.stand(actor.x, actor.z, dt);
        watch({ ...actor, yaw: van.yaw }, 3.21, -1.62, 1.95, dt);
        if (gap < 2.1 || !way || opening) {
          if (!opening) latch(s, false);
          opening = Math.min(1, opening + dt / 0.64);
          view.load(smooth(opening));
        }
      } else if (phase === 'board') {
        if (!opening || (gap > 1.3 && !loaded && t < 0.12)) {
          cut();
          put({ ...door, yaw: van.yaw });
          opening = 1;
        }
        const u = smooth(t / 1.1);
        view.load(1 - smooth((t - 1.07) / (BOARD_S - 1.07)));
        const at = offset(van, 0, -DOOR_M + u * 1.81);
        if (!loaded) {
          put({ ...at, yaw: van.yaw });
          s.previous = s.current = { ...s.current!, y: van.y + smooth((u - 0.34) * 2.7) * 0.29 };
          if (t > 0.35 && s.playerCamera.body.acting() !== 'bow') s.playerCamera.body.act('bow');
          if (u >= 0.92) {
            s.playerCamera.setHidden(true);
            loaded = true;
          }
        }
        officer.stand(van.x, van.z, dt);
        officer.act('point', t);
        watch({ ...van, ...door }, 3.63, -1.15, 1.78, dt);
      } else if (phase === 'journey') {
        if (!vehicle && s.surface) {
          latch(s, true);
          view.load(0);
          vehicle = vanMotor(s, unit, ports, s.surface);
        }
        const at = vehicle?.drive(dt, t, destination, null, TRAVEL_MPS) ?? van;
        put(at);
        watch(at, 7.56, -2, 3.54, dt);
      }
      return opening >= 1 && (!way || gap < 0.16);
    },
    dispose() {
      vehicle?.car.motor.dispose();
      vehicle = null;
    },
  };
}
