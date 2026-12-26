// A click or a tap on a passer-by: the player runs up and punches them. What the
// passer-by does about it is in render/pedestrian-deeds.ts.
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { noiseBurst, tone, type Voice } from '../audio/synth';
import { BUTTON, TICK_DT, type PlayerInput } from '../game/state';
import { playsRough } from '../render/avatars/player-wardrobe';
import type { Sight } from '../render/pedestrian-pick';
import type { Spot } from '../render/pedestrian-deeds';
import { createComicBurst } from '../ui/comic-burst';
import { createCombo, type Blow } from './brawl-combo';
import { createGrit } from './brawl-grit';
import type { Session } from './session';

export interface Brawl {
  update(dt: number): void;
  /** Leads the player to the one they mean; changes the input of this tick. */
  steer(sample: PlayerInput, at: Spot): void;
  /** Somebody hits back from there. */
  onBlow(from: Spot): void;
}

/** Somebody further away than this is not meant, m. */
const REACH_M = 5;
/** Without anybody in the line of sight the nearest one in front is meant. */
const FRONT_M = 2.2;
const RUN_UP_S = 1.5;
const RUN_FROM_M = 2.2;
const MISS_M = 0.8;
/** Somebody who gets no nearer than this per tick has run into something, m. */
const STUCK_M = 0.02;
const STUCK_TICKS = 5;
const BLOW_SPEED = 1.2;
const SCARE = { clip: 'wave_both', hitS: 0.3, restS: 0.8, reachM: 2 } as const;
/** The player is shown from outside this long after the last blow, s. */
const WATCH_S = 4.5;
/** The fight is watched from behind and beside the player, so that both are seen, m. */
const EYE = { behind: 2, aside: 2.5, up: 1.75 };
const AIM_UP_M = 0.85;
const TURN_PER_S = 14;
const TAP_MS = 260;
const TAP_PX = 14;
const HEAD_M = 1.45;
const BANGS = ['БАЦ!', 'БУМ!', 'ХЛОП!', 'ТАДАМ!'];
const JOLT = { trauma: 0.22, kickRad: 0.015 };

const bonk = (voice: Voice, heavy: boolean): void => {
  noiseBurst(voice, { filter: 'lowpass', fromHz: 900, toHz: 160, seconds: 0.09, gain: 0.5 });
  const from = heavy ? 260 : 380;
  tone(voice, { type: 'triangle', fromHz: from, toHz: from / 3, seconds: 0.16, gain: 0.7 });
  if (heavy) tone(voice, { fromHz: 520, toHz: 1040, seconds: 0.14, gain: 0.25, at: 0.08 });
};
const whoosh = (voice: Voice): void =>
  noiseBurst(voice, {
    filter: 'bandpass',
    fromHz: 500,
    toHz: 1600,
    q: 1.2,
    seconds: 0.14,
    gain: 0.3,
  });

export function createBrawl(s: Session): Brawl {
  const burst = createComicBurst();
  const combo = createCombo();
  const grit = createGrit(() => s.vitals?.blow() ?? false);
  let timeS = 0;
  const { playerCamera } = s;
  let target: number | null = null;
  /** Fists for grown people when the player is no small child; a loud «boo» for the others. */
  let rough = true;
  let runUpS = 0;
  let lastWay = Infinity;
  let stuck = 0;
  let blow: (Omit<Blow, 'clip' | 'heavy'> & { heavy: boolean | null }) | null = null;
  let blowS = 0;
  let dealt = false;
  let queued = false;
  let sinceBlowS = Infinity;
  let watchS = 0;
  let bangs = 0;
  let wasLocked = false;
  const eye = new Vector3();
  const aim = new Vector3();
  let down: { id: number; x: number; y: number; at: number } | null = null;

  const ready = (): boolean =>
    !s.law?.detained() &&
    s.onFoot() &&
    !s.walker?.aloft() &&
    !s.current?.swimming &&
    !s.stage &&
    !s.impacts.kind() &&
    !s.keyboardOwned() &&
    s.pedestrians !== null;

  /** The body must be seen in a fight, whatever the camera. */
  const watch = (person: Spot): void => {
    watchS = WATCH_S;
    if (playerCamera.shown === 'first') playerCamera.borrow('third');
    const hero = s.current;
    // Who goes round the player with the mouse looks from where they like.
    if (!hero || playerCamera.shown === 'orbit') return;
    const far = Math.hypot(person.x - hero.x, person.z - hero.z) || 1;
    const ahead = { x: (person.x - hero.x) / far, z: (person.z - hero.z) / far };
    aim.set((person.x + hero.x) / 2, hero.y + AIM_UP_M, (person.z + hero.z) / 2);
    eye.set(
      hero.x - ahead.x * EYE.behind - ahead.z * EYE.aside,
      hero.y + EYE.up,
      hero.z - ahead.z * EYE.behind + ahead.x * EYE.aside,
    );
    playerCamera.setScene({ eye, aim });
  };
  const unwatch = (): void => {
    if (watchS <= 0) return;
    watchS = 0;
    playerCamera.setScene(null);
    playerCamera.borrow(null);
  };

  const label = (text: string, at: Vector3, tone: 'hit' | 'ouch'): void => {
    const engine = s.engine;
    const camera = s.scene.activeCamera;
    if (!camera) return;
    const width = engine.getRenderWidth();
    const height = engine.getRenderHeight();
    const view = camera.viewport.toGlobal(width, height);
    const seen = Vector3.Project(at, Matrix.IdentityReadOnly, s.scene.getTransformMatrix(), view);
    if (seen.z < 0 || seen.z > 1) return;
    const { clientWidth, clientHeight } = s.canvas;
    burst.show(text, (seen.x / width) * clientWidth, (seen.y / height) * clientHeight, tone);
  };

  const strike = (id: number | null): void => {
    const next = rough ? combo.next(sinceBlowS) : { ...SCARE, heavy: null };
    target = id;
    blow = next;
    blowS = 0;
    dealt = false;
    queued = false;
    playerCamera.body.act(next.clip, { firm: true, speed: BLOW_SPEED });
    s.audio.play({ sound: 'whoosh', gain: 0.35 }, whoosh);
  };

  const land = (): void => {
    dealt = true;
    const hero = s.current;
    const person = target === null ? null : s.pedestrians?.personAt(target);
    if (!hero || !person || target === null || !blow) return;
    if (Math.hypot(person.x - hero.x, person.z - hero.z) > blow.reachM + MISS_M) return;
    const at = new Vector3(person.x, person.y + HEAD_M, person.z);
    if (blow.heavy === null) {
      s.pedestrians!.scare(target, hero);
      label('БУ!', at, 'hit');
      return;
    }
    s.stats?.deed('fight');
    const { officer } = person;
    const result = s.pedestrians!.strike(target, hero, blow.heavy);
    if (result === 'missed' || result === 'dodged') return;
    s.law?.offence(officer ? 'hitOfficer' : 'hit');
    const knocked = result === 'knocked';
    if (knocked) s.law?.offence('knockOut');
    label(knocked ? 'БАБАХ!' : BANGS[bangs++ % BANGS.length]!, at, 'hit');
    s.audio.play({ sound: 'bonk', gain: 0.5 }, voice => bonk(voice, knocked));
    playerCamera.jolt(knocked ? JOLT.trauma * 1.4 : JOLT.trauma, JOLT.kickRad);
  };

  const sightAt = (x: number, y: number): Sight | null => {
    const camera = s.scene.activeCamera;
    if (!camera) return null;
    // Exactly the ray through this point of the picture.
    const ray = s.scene.createPickingRay(x, y, null, camera);
    const { origin, direction } = ray;
    return {
      x: origin.x,
      y: origin.y,
      z: origin.z,
      dx: direction.x,
      dy: direction.y,
      dz: direction.z,
    };
  };

  /** `aimed`: a finger or a free cursor shows whom; a locked mouse only gives the direction. */
  const attack = (x: number, y: number, aimed: boolean): void => {
    const hero = s.current;
    if (!ready() || !hero || !s.pedestrians) return;
    if (blow) {
      queued = true;
      return;
    }
    const sight = sightAt(x, y);
    const person =
      (sight && s.pedestrians.pick(sight, hero, REACH_M)) ??
      (aimed ? null : s.pedestrians.inFront(hero, s.input.getLook().yaw, FRONT_M));
    if (!person) {
      rough = playsRough(s.look.body);
      if (rough && !aimed && playerCamera.shown !== 'first') strike(null);
      return;
    }
    s.emotes?.stop();
    target = person.id;
    rough = person.rough && playsRough(s.look.body);
    runUpS = RUN_UP_S;
    lastWay = Infinity;
    stuck = 0;
  };

  const forget = (): void => {
    target = null;
    runUpS = 0;
    blow = null;
    queued = false;
  };

  const onPointerDown = (event: PointerEvent): void => {
    wasLocked = document.pointerLockElement === s.canvas;
    down =
      event.pointerType === 'touch'
        ? { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp }
        : null;
  };
  const onPointerUp = (event: PointerEvent): void => {
    if (!down || down.id !== event.pointerId) return;
    const { x, y, at } = down;
    down = null;
    const still = Math.hypot(event.clientX - x, event.clientY - y) < TAP_PX;
    const rect = s.canvas.getBoundingClientRect();
    if (still && event.timeStamp - at < TAP_MS) attack(x - rect.left, y - rect.top, true);
  };
  const onClick = (event: MouseEvent): void => {
    if ((event as PointerEvent).pointerType === 'touch') return;
    const { clientWidth, clientHeight } = s.canvas;
    if (wasLocked) attack(clientWidth / 2, clientHeight / 2, false);
    else {
      const rect = s.canvas.getBoundingClientRect();
      attack(event.clientX - rect.left, event.clientY - rect.top, true);
    }
  };
  s.canvas.addEventListener('pointerdown', onPointerDown);
  s.canvas.addEventListener('pointerup', onPointerUp);
  s.canvas.addEventListener('click', onClick);
  s.onDispose(() => {
    s.canvas.removeEventListener('pointerdown', onPointerDown);
    s.canvas.removeEventListener('pointerup', onPointerUp);
    s.canvas.removeEventListener('click', onClick);
    burst.dispose();
  });

  const yawTo = (from: Spot, to: Spot): number => Math.atan2(from.x - to.x, from.z - to.z);

  return {
    update(dt) {
      const free =
        s.onFoot() && !s.walker?.aloft() && !s.current?.swimming && !s.stage && !s.impacts.kind();
      s.pedestrians?.setHero(free ? s.current : null);
      if (!free) {
        forget();
        if (!s.stage) unwatch();
        watchS = 0;
        return;
      }
      sinceBlowS += dt;
      timeS += dt;
      if (blow) {
        blowS += dt * BLOW_SPEED;
        sinceBlowS = 0;
        if (!dealt && blowS >= blow.hitS) land();
        if (blowS >= blow.restS) {
          blow = null;
          if (queued && target !== null) runUpS = RUN_UP_S;
          else target = null;
          queued = false;
        }
      }
      if (watchS > dt) watchS -= dt;
      else unwatch();
    },
    steer(sample, at) {
      if (target === null) {
        if (blow) sample.forward = sample.strafe = 0;
        else if (sample.forward !== 0 || sample.strafe !== 0) unwatch();
        return;
      }
      const person = s.pedestrians?.personAt(target);
      if (!person) {
        target = null;
        return;
      }
      watch(person);
      const yaw = yawTo(at, person);
      const way = Math.hypot(person.x - at.x, person.z - at.z);
      const { yaw: look, pitch } = s.input.getLook();
      if (playerCamera.shown !== 'orbit') {
        // The view behind the back turns with the player, but not at one stroke.
        const by = Math.atan2(Math.sin(yaw - look), Math.cos(yaw - look));
        s.input.setLook(look + by * Math.min(1, TICK_DT * TURN_PER_S), pitch);
        sample.yaw = s.input.getLook().yaw;
      } else sample.yaw = yaw;
      sample.strafe = 0;
      sample.forward = 0;
      sample.buttons = 0;
      if (blow) return;
      if ((runUpS -= TICK_DT) <= 0) {
        target = null;
        return;
      }
      stuck = lastWay - way < STUCK_M ? stuck + 1 : 0;
      lastWay = way;
      const near = rough ? 1.05 : SCARE.reachM;
      // Behind a fence or a bench the arm must do.
      if (way > near && (stuck < STUCK_TICKS || way > near + MISS_M)) {
        sample.forward = 1;
        if (way > RUN_FROM_M) sample.buttons = BUTTON.SPRINT;
        return;
      }
      strike(target);
    },
    onBlow(from) {
      const hero = s.current;
      if (!hero || !ready()) return;
      watch(from);
      const face = Math.abs(Math.sin(bangs * 2.4)) < 0.5;
      // A small child is never hurt.
      if (!playsRough(s.look.body)) return;
      if (grit.hit() === 'fall') {
        // Knocked out: WASTED, and somewhere else (player-impacts.ts).
        forget();
        unwatch();
        playerCamera.body.stop();
        const far = Math.hypot(hero.x - from.x, hero.z - from.z) || 1;
        s.impacts.beat({ x: (hero.x - from.x) / far, z: (hero.z - from.z) / far });
        return;
      }
      if (!blow) playerCamera.body.act(face ? 'hit_head' : 'hit_body', { firm: true, speed: 1.4 });
      bangs++;
      playerCamera.jolt(JOLT.trauma, JOLT.kickRad);
      label('ОЙ!', new Vector3(hero.x, hero.y + HEAD_M, hero.z), 'ouch');
      s.audio.play({ sound: 'bonk', gain: 0.35 }, voice => bonk(voice, false));
    },
  };
}
