// The eye of a bout: from the side, the own fighter on the left, as near as both of them fit. It
// greets each fighter up close, trembles with a heavy blow and goes to the winner at the end.
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { ahead, type Fighter } from '../fight/fighter';
import { FLOOR_M, fromRing } from '../fight/place';
import type { Rounds } from '../fight/rounds';
import type { Session } from './session';

const FOV = 0.66;
/** What has to fit: air beside the two, the height of the picture at them, m. */
const FIT = { besideM: 2.5, highM: 2.75, mostM: 7.2 };
const EYE_UP_M = 1.3;
const LOOK_UP_M = 1.02;
/** How fast the eye goes round after the fighters, and follows them, 1/s. */
const RATE = { round: 3.4, follow: 6, zoom: 3 };
/** Frames of the greeting each fighter is shown up close. */
const GREET_F = [6, 82, 154] as const;
const CLOSE = { awayM: 3.1, aside: 1.36, upM: 1.15, lookM: 0.98 };
/** When the eye goes to the winner, frames after the last blow. */
const WINNER_F = 104;
const WINNER = { awayM: 3, aside: 0.5, upM: 1.15, lookM: 1.05 };
const SHAKE = { fade: 9, rate: 47 };

export interface ArenaEye {
  /** Where it is in the ring, for what must not stand in its way. */
  readonly at: { x: number; z: number };
  frame(seen: readonly [Fighter, Fighter], rounds: Rounds, dt: number): void;
  /** A heavy blow, m. */
  shake(size: number): void;
  dispose(): void;
}

export function createArenaEye(s: Session, groundY: number): ArenaEye {
  const before = s.scene.activeCamera;
  const camera = new UniversalCamera('arena-eye', Vector3.Zero(), s.scene);
  camera.inputs.clear();
  camera.fov = FOV;
  camera.minZ = 0.1;
  camera.maxZ = before?.maxZ ?? 2000;
  camera.getViewMatrix(true);
  s.scene.activeCamera = camera;
  const floor = groundY + FLOOR_M;
  const at = { x: -4, z: 0 };
  const eye = new Vector3(-4, EYE_UP_M, 0);
  const look = new Vector3(0, LOOK_UP_M, 0);
  const goal = { eye: new Vector3(), look: new Vector3() };
  let turn: number | null = null;
  let away = 4;
  let shaken = 0;
  let clock = 0;
  let shot = '';

  const closeTo = (
    { x, z, yaw }: Fighter,
    { awayM, aside, upM, lookM }: typeof CLOSE,
    way: number,
  ) => {
    const [sin, cos] = ahead(yaw + aside * way);
    goal.eye.set(x + sin * awayM, upM, z + cos * awayM);
    goal.look.set(x, lookM, z);
  };
  const fromSide = ([a, b]: readonly [Fighter, Fighter], dt: number): void => {
    const gap = Math.hypot(b.x - a.x, b.z - a.z);
    const wanted = Math.atan2(b.x - a.x, b.z - a.z);
    if (turn === null) turn = wanted;
    else {
      const by = Math.atan2(Math.sin(wanted - turn), Math.cos(wanted - turn));
      turn += by * (1 - Math.exp(-RATE.round * dt));
    }
    const high = Math.max(a.phase === 'air' ? a.y : 0, b.phase === 'air' ? b.y : 0);
    const half = Math.tan(FOV / 2);
    const aspect = s.engine.getAspectRatio(camera);
    const fits = Math.max(
      (gap + FIT.besideM) / (2 * half * aspect),
      (FIT.highM + Math.max(0, high - 0.8)) / (2 * half),
    );
    away += (Math.min(FIT.mostM, fits) - away) * (1 - Math.exp(-RATE.zoom * dt));
    const [sin, cos] = ahead(turn);
    const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
    // The way to the other fighter goes right: the eye stands at the right hand of the own one.
    goal.eye.set(x - cos * away, EYE_UP_M + high * 0.15, z + sin * away);
    goal.look.set(x, LOOK_UP_M + Math.max(0, high - 0.6) * 0.4, z);
  };

  return {
    at,
    frame(seen, rounds, dt) {
      const { stage, frames, number, winner } = rounds;
      let now = 'side';
      const greets = stage === 'greeting' && number === 1;
      if (greets && frames >= GREET_F[0] && frames < GREET_F[2])
        now = frames < GREET_F[1] ? 'first' : 'second';
      else if (winner !== null && (stage === 'over' || (stage === 'after' && frames > WINNER_F)))
        now = 'winner';
      fromSide(seen, dt);
      if (now === 'first') closeTo(seen[0], CLOSE, -1);
      else if (now === 'second') closeTo(seen[1], CLOSE, 1);
      else if (now === 'winner')
        closeTo(
          seen[winner!],
          { ...WINNER, aside: WINNER.aside + frames * 0.0012 },
          winner ? 1 : -1,
        );
      const cut = shot === '' || (now !== shot && greets) || (shot === 'winner' && now === 'side');
      shot = now;
      const k = cut ? 1 : 1 - Math.exp(-(now === 'winner' ? RATE.zoom : RATE.follow) * dt);
      Vector3.LerpToRef(eye, goal.eye, k, eye);
      Vector3.LerpToRef(look, goal.look, k, look);

      clock += dt;
      shaken *= Math.exp(-SHAKE.fade * dt);
      const [sin, cos] = [Math.sin(clock * SHAKE.rate), Math.cos(clock * SHAKE.rate * 1.31)];
      at.x = eye.x;
      at.z = eye.z;
      const from = fromRing(eye.x, eye.z);
      const to = fromRing(look.x, look.z);
      camera.position.set(from.x, floor + eye.y + sin * shaken, from.z);
      camera.setTarget(new Vector3(to.x + cos * shaken, floor + look.y + cos * shaken * 0.6, to.z));
    },
    shake(size) {
      shaken = Math.max(shaken, size);
    },
    dispose() {
      if (s.scene.activeCamera === camera) s.scene.activeCamera = before;
      camera.dispose();
    },
  };
}
