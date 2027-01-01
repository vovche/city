// The bungee jump in the running game: the instructor on the Strimka Lan bridge, the way over the
// railing, the countdown, the jump and the winch back up. Kamianets only.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { noiseBurst, tone } from '../audio/synth';
import { placeBody } from '../camera/player-knockdown';
import {
  along,
  CLEAR_OUT_M,
  cordFor,
  EDGE,
  FLOOR_M,
  hangingAt,
  leap,
  rigAt,
  rigOf,
  STAIRS,
  stepJumper,
  stretchOf,
  TIP,
  WAY_UP,
  yawOut,
  type Cord,
  type Jumper,
  type Spot,
} from '../drive/bungee';
import type { PlayerInput } from '../game/state';
import { boxDistance, boxFromPose, type GroundBox } from '../drive/city-collision';
import { createBungeeRig, type BungeeRig } from '../render/bungee-rig';
import { createPlayerFigure, type PlayerFigure } from '../render/avatars/player-figure';
import { normalizeLook } from '../render/avatars/player-look';
import { figureHeight, yawTo } from './street-girls';
import type { Session } from './session';
import { TOWN } from './town';

const DRAW_M = 320;
const HIDE_M = 350;
const SOLID_M = 30;
const SOLID_ID = 900_110;
/** From the steps to who may press the action key, m: also over the curb of the carriageway. */
const REACH_M = 2.4;
/** The instructor turns to a player this near, m. */
const GREET_M = 18;
const WALK_MPS = 1.9;
const COUNT_S = 3;
/** The body turns head down in this long, s, and the winch turns it back. */
const DIVE_S = 1.3;
const LAND_S = 1.4;
/** One may ask for the winch after this long; by itself it comes later, s. */
const ASK_S = 6;
const HANG_S = 24;
const WINCH_MPS = 7;
/** The winch stops with the ankles this far under the tip of the arm, m. */
const UNDER_TIP_M = 0.7;
const SPIN_PER_S = 0.35;
/** The view from the side: how far, and never nearer to the bridge than the jumper by less than this, m. */
const VIEW_M = 9;
const VIEW_OUT_M = 2.5;
const VIEW_OVER_GROUND_M = 1.5;
const LEVEL_LOOK = -0.15;
/** Lets the line show on a phone too: there it tells what the buttons cannot. */
const CHIP = 'bell-chip--bungee';

/** The instructor on the platform: [along, out]. */
const INSTRUCTOR_AT = [1.1, 10.7] as const;
const INSTRUCTOR = {
  heightM: 1.78,
  look: normalizeLook({
    body: 'youth', top: 'tee', outer: 'vest', bottom: 'cargo', shoes: 'boots', hat: 'cap',
    gloves: 'gloves', back: 'none', hair: 'short', hairTone: 1,
    dyes: { top: '#2b3a4a', outer: '#f26a10', bottom: '#3d4035', hat: '#f4c20d' },
  }),
}; // prettier-ignore

const PRAISE = [
  'Кричали на п’ятірку.',
  'Ключі й дріб’язок тепер унизу.',
  'Зачіска сама вляжеться.',
  'Канат теж хвилювався.',
  'Сніданок тримався молодцем.',
] as const;

type Phase = 'idle' | 'up' | 'count' | 'jump' | 'lift' | 'back';

export interface BungeePlay {
  frame(dt: number): void;
  /** True when the jump owns the action button. */
  prompt(hint: HTMLElement | null): boolean;
  /** The action key; false when it is not concerned. */
  toggle(): boolean;
  /** From the first step on the stairs until the player is back on the pavement. */
  busy(): boolean;
  debug?: {
    state(): { phase: Phase; x: number; y: number; z: number; jumps: number; spareM: number };
  };
}

export function createBungeePlay(s: Session): BungeePlay {
  if (TOWN.id !== 'kamianets' || s.params.mode === 'build')
    return { frame() {}, prompt: () => false, toggle: () => false, busy: () => false };

  let phase: Phase = 'idle';
  let phaseS = 0;
  let metres = 0;
  let pavementY: number | null = null;
  let surfaceY = 0;
  let rig: BungeeRig | null = null;
  let instructor: PlayerFigure | null = null;
  let instructorYaw = yawOut;
  let solid = false;
  /** Where the player pressed the key, and the line they walk. */
  let came: Spot & { yaw: number } = { x: 0, y: 0, z: 0, yaw: 0 };
  let path: Spot[] = [];
  let cord: Cord | null = null;
  let jumper: Jumper | null = null;
  let spin = yawOut;
  let input: PlayerInput | null = null;
  let firstPerson = false;
  let jumps = 0;
  let spareM = 0;
  let told = '';
  let boings = 0;
  let counted = 0;
  let flailS = 0;
  let frameS = 0;
  /** The instructor pulls the jumper in over the platform and turns them on their feet. */
  let landing: { from: Spot; timeS: number } | null = null;
  let chip: HTMLElement | null = null;
  const eye = new Vector3();
  const aim = new Vector3();
  const rotation = new Quaternion();

  const at = (a: number, o: number, u: number): Spot => rigAt(a, o, u, pavementY!);
  const edge = (): Spot => at(EDGE[0], EDGE[1], FLOOR_M);
  const figure = (): number => figureHeight(INSTRUCTOR);

  const freeView = (): void => {
    const camera = s.playerCamera;
    camera.setScene(null);
    camera.setHang(null);
    camera.setHidden(false);
    camera.body.hold(null);
  };

  /** Back to the start; `place` puts the player where they came from. */
  const end = (place: boolean): void => {
    freeView();
    phase = 'idle';
    jumper = null;
    landing = null;
    input = null;
    if (!place || !s.walker?.riding()) return;
    s.walker.place(came.x, came.z, came.yaw);
    s.input.setLook(came.yaw, LEVEL_LOOK);
    s.snapToWalker();
  };

  const enter = (next: Phase): void => {
    phase = next;
    phaseS = metres = 0;
  };

  const clear = (): void => {
    rig?.dispose();
    instructor?.dispose();
    rig = instructor = null;
  };
  s.onDispose(clear);

  const sound = (name: string, gain: number, render: Parameters<Session['audio']['play']>[1]) =>
    s.audio.play({ sound: name, gain }, render);

  const stairsBox = (): GroundBox => {
    const a = rigAt(STAIRS.from, STAIRS.inner, 0, 0);
    const b = rigAt(STAIRS.end, STAIRS.inner, 0, 0);
    const c = rigAt(STAIRS.end, STAIRS.outer, 0, 0);
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const wide = Math.hypot(c.x - b.x, c.z - b.z);
    return boxFromPose(
      (a.x + c.x) / 2,
      (a.z + c.z) / 2,
      Math.atan2(a.x - b.x, a.z - b.z),
      long / 2,
      wide / 2,
    );
  };
  const stairs = stairsBox();
  const setSolid = (on: boolean): void => {
    if (on === solid || !s.collision) return;
    solid = on;
    if (on) s.collision.setSolid(SOLID_ID, stairs);
    else s.collision.removeSolid(SOLID_ID);
  };

  const near = (): boolean => {
    if (phase !== 'idle' || !rig || pavementY === null || !s.walker || !s.onFoot()) return false;
    const { walker } = s;
    const { x, y, z, grounded } = walker.get();
    return (
      grounded &&
      !s.stage &&
      !walker.riding() &&
      !walker.aloft() &&
      Math.abs(y - pavementY) < 1 &&
      boxDistance(stairs, x, z) < REACH_M
    );
  };

  /** Under the jumper: the ground or the river, the highest place within the swing. */
  const surfaceUnder = (): number => {
    let top = -Infinity;
    for (let a = -8; a <= 8; a += 4)
      for (let o = -4; o <= 8; o += 4) {
        const { x, z } = at(TIP[0] + a, TIP[1] + o, 0);
        top = Math.max(top, s.collision!.heightAt(x, z), s.water?.surfaceAt(x, z) ?? -Infinity);
      }
    return top;
  };

  /** Ticks of the walker: on the platform they walk, on the cord they are carried. */
  const ride = (sample: PlayerInput, dt: number) => {
    input = sample;
    if (phase === 'up' || phase === 'back') {
      metres += WALK_MPS * dt;
      const { done, ...place } = along(path, metres);
      if (done && phase === 'up') {
        enter('count');
        spin = yawOut;
        aimView(s.playerCamera.firstPerson);
      }
      // Not from inside the walker's own step.
      else if (done) queueMicrotask(() => phase === 'back' && end(true));
      return place;
    }
    const { x, y, z } = jumper ?? edge();
    return { x, y, z, yaw: yawOut };
  };

  const start = (): void => {
    const { walker } = s;
    if (!walker) return;
    came = { ...walker.get() };
    surfaceY = surfaceUnder();
    const stand = edge();
    cord = cordFor(at(...TIP), stand.y, surfaceY);
    path = [came, ...WAY_UP.map(place => at(...place))];
    s.emotes?.stop();
    enter('up');
    told = '';
    counted = 0;
    walker.mount(ride);
    s.snapToWalker();
  };

  const walkBack = (): void => {
    freeView();
    jumper = null;
    path = [came, ...WAY_UP.map(place => at(...place))].reverse();
    enter('back');
    s.input.setLook(yawOut + Math.PI, LEVEL_LOOK);
  };

  const say = (text: string): void => s.economy?.say(text);

  /** The side view looks at the bridge from over the river; the player may turn it. */
  const aimView = (first: boolean): void => {
    firstPerson = first;
    if (first) s.input.setLook(yawOut, phase === 'count' ? -0.5 : -1.1);
    else s.input.setLook(yawOut + Math.PI - 0.75, -0.12);
  };

  /** Puts the body and the camera where the jumper is; `turned` 1 = head down. */
  const show = (j: Spot, turned: number): void => {
    const camera = s.playerCamera;
    const { head, face } = hangingAt(j, cord!.tip, turned, spin);
    const tall = camera.height();
    const [hx, hy, hz] = head;
    const [fx, fy, fz] = face;
    Quaternion.RotationQuaternionFromAxisToRef(
      new Vector3(fy * hz - fz * hy, fz * hx - fx * hz, fx * hy - fy * hx),
      new Vector3(hx, hy, hz),
      new Vector3(-fx, -fy, -fz),
      rotation,
    );
    const middle = { x: j.x + (hx * tall) / 2, y: j.y + (hy * tall) / 2, z: j.z + (hz * tall) / 2 };
    camera.setHang({ ...middle, rotation });
    const flail = phase === 'jump' ? Math.max(0.5, 2.2 - phaseS * 0.25) : 0.5;
    flailS += flail * frameS;
    camera.body.hold(phase === 'count' ? null : { clip: 'wave_both', timeS: 0.6 + (flailS % 2) });
    const first = camera.firstPerson;
    if (first !== firstPerson) aimView(first);
    camera.setHidden(first);
    const { yaw, pitch } = s.input.getLook();
    const way = {
      x: -Math.sin(yaw) * Math.cos(pitch),
      y: Math.sin(pitch),
      z: -Math.cos(yaw) * Math.cos(pitch),
    };
    if (first) {
      const up = tall - 0.15;
      eye.set(j.x + hx * up + fx * 0.12, j.y + hy * up + fy * 0.12, j.z + hz * up + fz * 0.12);
      aim.set(eye.x + way.x, eye.y + way.y, eye.z + way.z);
    } else {
      aim.set(middle.x, middle.y, middle.z);
      eye.set(aim.x - way.x * VIEW_M, aim.y - way.y * VIEW_M, aim.z - way.z * VIEW_M);
      // Out over the river, never between the girders.
      const [a, o] = rigOf(eye.x, eye.z);
      const least = Math.max(CLEAR_OUT_M, rigOf(aim.x, aim.z)[1]) + VIEW_OUT_M;
      if (o < least) {
        const { x, z } = at(a, least, 0);
        eye.x = x;
        eye.z = z;
      }
      eye.y = Math.max(eye.y, surfaceY + VIEW_OVER_GROUND_M);
    }
    camera.setScene({ eye, aim });
  };

  const count = (): void => {
    const second = Math.floor(phaseS);
    if (second >= counted && second < COUNT_S) {
      counted = second + 1;
      sound('bungee-count', 0.3, v =>
        tone(v, { fromHz: 620, toHz: 600, seconds: 0.14, gain: 0.5 }),
      );
    }
    if (phaseS < COUNT_S) return;
    enter('jump');
    jumper = leap(edge());
    flailS = boings = 0;
    aimView(s.playerCamera.firstPerson);
    sound('bungee-leap', 0.45, v =>
      noiseBurst(v, {
        filter: 'bandpass',
        fromHz: 260,
        toHz: 1500,
        q: 0.7,
        seconds: 2.6,
        gain: 0.8,
      }),
    );
  };

  const fly = (dt: number): void => {
    const j = jumper!;
    const push = { x: 0, z: 0 };
    if (input) {
      // The stick swings the jumper the way it points on the screen.
      const { yaw } = s.input.getLook();
      const { forward, strafe } = input;
      const long = Math.max(1, Math.hypot(forward, strafe));
      push.x = (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) / long;
      push.z = (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) / long;
    }
    const wasTaut = stretchOf(j, cord!) > 0;
    stepJumper(j, cord!, push, dt);
    spin += SPIN_PER_S * dt;
    if (!wasTaut && stretchOf(j, cord!) > 0 && boings++ < 4)
      sound('bungee-stretch', 0.4 / boings, v => {
        tone(v, { type: 'triangle', fromHz: 70, toHz: 190, seconds: 1.5, gain: 0.5 });
        noiseBurst(v, { filter: 'lowpass', fromHz: 300, toHz: 900, seconds: 1.2, gain: 0.25 });
      });
    if (phaseS > HANG_S) enter('lift');
  };

  const winch = (dt: number): void => {
    const j = jumper!;
    const { tip } = cord!;
    const goal = tip.y - UNDER_TIP_M;
    const left = goal - j.y;
    // Starts with what the cord gave and slows down under the arm.
    const speed = Math.min(WINCH_MPS, 0.5 + left * 1.2);
    j.vy += Math.max(-12 * dt, Math.min(12 * dt, speed - j.vy));
    j.y = Math.min(goal, j.y + j.vy * dt);
    // The pendulum calms down while it gets short.
    const share = 1 - Math.exp(-1.4 * dt);
    j.x += (tip.x - j.x) * share;
    j.z += (tip.z - j.z) * share;
    if (left > 0.05 || Math.hypot(tip.x - j.x, tip.z - j.z) > 0.25) landing = null;
    else landing ??= { from: { ...j }, timeS: 0 };
  };
  const pullIn = (dt: number): number => {
    const { from } = landing!;
    landing!.timeS += dt;
    const t = Math.min(1, landing!.timeS / LAND_S);
    const k = t * t * (3 - 2 * t);
    const to = edge();
    Object.assign(jumper!, {
      x: from.x + (to.x - from.x) * k,
      y: from.y + (to.y - from.y) * k,
      z: from.z + (to.z - from.z) * k,
    });
    return 1 - t;
  };

  const report = (): void => {
    jumps++;
    const j = jumper!;
    const fingers = Math.max(0, j.lowestY - 2.1 - surfaceY);
    spareM = fingers;
    told =
      `Стрибок № ${jumps}: ${Math.round(j.fastest * 3.6)} км/год, до низу лишалося ` +
      `${fingers.toFixed(1).replace('.', ',')} м. ${PRAISE[(jumps - 1) % PRAISE.length]}`;
    // A phone reads it in the line below, for the messages of the purse are hidden there.
    say(told);
  };

  const drawInstructor = (dt: number, player: Spot | null): void => {
    const spot = at(INSTRUCTOR_AT[0], INSTRUCTOR_AT[1], FLOOR_M);
    if (!instructor) {
      instructor = createPlayerFigure(s.scene, 'bungee-instructor', figure());
      instructor.setLook(INSTRUCTOR.look);
    }
    const away = player ? Math.hypot(player.x - spot.x, player.z - spot.z) : Infinity;
    const goal = player && away < GREET_M && away > 0.5 ? yawTo(spot, player) : yawOut + Math.PI;
    const turn = Math.atan2(Math.sin(goal - instructorYaw), Math.cos(goal - instructorYaw));
    instructorYaw += Math.max(-2.5 * dt, Math.min(2.5 * dt, turn));
    const clip =
      phase === 'count'
        ? 'clap'
        : phase === 'jump'
          ? 'cheer'
          : phase === 'idle' && away < GREET_M
            ? 'wave'
            : null;
    if (clip !== instructor.acting()) {
      if (clip) instructor.act(clip, { hold: true });
      else instructor.stopAct();
    }
    placeBody(instructor.root, spot, figure(), instructorYaw, 0);
    instructor.step({ dt, metres: 0, airborne: false }, spot.y);
  };

  return {
    busy: () => phase !== 'idle',
    debug: {
      state() {
        const { x, y, z } = jumper ?? s.walker?.get() ?? { x: 0, y: 0, z: 0 };
        return { phase, x, y, z, jumps, spareM };
      },
    },
    frame(dt) {
      frameS = dt;
      chip?.classList.remove(CHIP);
      const { collision, walker } = s;
      // Knocked down, moved by the map, in the air: the cord hangs alone again.
      if (phase !== 'idle' && (!walker?.riding() || !s.onFoot() || s.impacts.kind() || s.stage))
        end(!!walker?.riding());
      const view = s.scene.activeCamera?.globalPosition;
      const [a, o] = [TIP[0], STAIRS.inner];
      const spot = rigAt(a, o, 0, 0);
      const away = view ? Math.hypot(view.x - spot.x, view.z - spot.z) : Infinity;
      if (!collision || s.site || away > HIDE_M) {
        setSolid(false);
        pavementY = null;
        return clear();
      }
      const deck = collision.deckAt(spot.x, spot.z);
      if (!rig) {
        if (away > DRAW_M || deck === null) return;
        pavementY = s.surfaceIndex.heightAt(spot.x, spot.z) ?? deck;
        rig = createBungeeRig(s.scene, pavementY);
        rig.cord(edge(), cordFor(at(...TIP), edge().y, surfaceUnder()).rest);
      }
      const player = s.onFoot() ? walker!.get() : (s.drive?.pose() ?? null);
      const level = !!player && Math.abs(player.y - pavementY!) < 6;
      setSolid(away < SOLID_M && level && phase === 'idle');
      drawInstructor(dt, player);
      if (phase === 'idle') return;
      phaseS += dt;
      if (jumper) {
        // The cord meets the ankles as the camera has just drawn them; then time goes on.
        const tight = phase === 'lift' ? 0 : cord!.rest;
        rig.cord(jumper, tight);
      } else rig.cord(edge(), cord!.rest);
      if (phase === 'count') count();
      else if (phase === 'jump') fly(dt);
      else if (phase === 'lift' && !landing) winch(dt);
      if (phase === 'count') return show(edge(), 0);
      if (!jumper) return;
      let turned = phase === 'jump' ? phaseS / DIVE_S : 1;
      if (phase === 'lift' && landing) turned = pullIn(dt);
      show(jumper, turned);
      if (landing && landing.timeS >= LAND_S) {
        landing = null;
        report();
        walkBack();
      }
    },
    prompt(hint) {
      if (!hint) return false;
      let text: string | null = null;
      let action: 'bungee' | 'refuse' | 'winch' | null = null;
      const touch = s.touchControls.visible;
      if (phase === 'idle') {
        if (near()) {
          text = touch ? 'Стрибнути з моста на канаті?' : 'G — банджі: стрибнути з моста на канаті';
          action = 'bungee';
        }
      } else if (phase === 'up') {
        text = 'Інструктор перевіряє вузол. Двічі.';
      } else if (phase === 'count') {
        text = `${Math.max(1, COUNT_S - Math.floor(phaseS))}…${touch ? '' : ' · G — передумати'}`;
        action = 'refuse';
      } else if (phase === 'jump') {
        const j = jumper!;
        const kmh = Math.round(Math.hypot(j.vx, j.vy, j.vz) * 3.6);
        const low = Math.max(0, Math.round(j.y - 2 - surfaceY));
        if (phaseS > ASK_S) action = 'winch';
        const keys = touch ? '' : ' · W A S D — гойдатися · G — нагору';
        text = `${kmh} км/год · до низу ${low} м${action ? keys : ' · можна кричати'}`;
      } else if (phase === 'lift') {
        text = 'Лебідка тягне нагору';
      } else {
        text = touch && told ? told : 'Ноги згадують, як ходити';
      }
      if (!text) return false;
      if (hint.textContent !== text) hint.textContent = text;
      hint.style.display = '';
      chip = hint;
      hint.classList.add(CHIP);
      s.touchControls.setCanEnter(action !== null, action ?? 'enter');
      return true;
    },
    toggle() {
      if (phase === 'idle') {
        if (!near()) return false;
        start();
      } else if (phase === 'count') {
        say('Передумати теж сміливо. Канат не образився.');
        walkBack();
      } else if (phase === 'jump' && phaseS > ASK_S) enter('lift');
      return true;
    },
  };
}
