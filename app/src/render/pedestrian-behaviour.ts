// What pedestrians do besides walking: stand about, chat, walk together, look at what passes, wave
// and hop aside from a fast car. Pure state and maths; the crowd renderer turns it into poses.
import type { MovingBody } from '../drive/impact-geometry';
import type { PeopleCategory } from './avatars/people-variants';
import type { Errand } from './pedestrian-errand';
import { personRoll } from './pedestrian-traits';

export type Company = 'none' | 'walk' | 'chat';

export interface Mood {
  plan?: Errand | undefined;
  /** Stands still for this long, s. */
  waitS: number;
  /** Where the body turns while standing; null keeps the walking direction. */
  faceYaw: number | null;
  company: Company;
  /** Id of the person they are with. */
  partner: number;
  /** Walks where the partner walks. */
  follows: boolean;
  /** Place beside the middle of the lane, m: usual and right now (hops included). */
  laneM: number;
  sideM: number;
  /** Time since the last hop; the arms fly up at its start, s. */
  hopS: number;
  hopTo: number;
  waveS: number;
  /** Waves again only after this, s. */
  waveRestS: number;
  /** Point the eyes follow, when `gazing`. */
  gazing: boolean;
  gazeX: number;
  gazeZ: number;
}

export interface Walker {
  id: number;
  x: number;
  z: number;
  yaw: number;
  /** Unit tangent of the lane where they are. */
  laneX: number;
  laneZ: number;
  mood: Mood;
}

export interface Viewer {
  x: number;
  z: number;
  speed: number;
}

const HOP_OUT_S = 0.28;
const HOP_BACK_S = 1.8;
const HOP_M = 0.75;
/** How long the fright of a hop shows, s. */
export const STARTLED_S = 0.9;
/** Cars slower than this frighten nobody, m/s. */
const FAST_CAR_MPS = 6;
/** A car is noticed when it will be alongside within this time, s. */
const NOTICE_AHEAD_S = 1.1;
/** Gap to the side of a passing car that still makes people hop, m. */
const CLOSE_PASS_M = 1.5;
/** A car closer than this to a straight hit leaves no time to hop, m. */
const NO_ESCAPE_M = 0.45;
const LOOK_AT_CAR_M = 18;
export const CAR_NOTICE_RANGE_M = LOOK_AT_CAR_M * 2;
const LOOK_AT_VIEWER_M = 9;
const WAVE_M = 11;
const WAVE_S = 2.4;
const WAVE_REST_S = 30;
const CALM_VIEWER_MPS = 4;
/** Beside each other: half of the distance between two people who walk together, m. */
const TOGETHER_M = 0.36;
/** Distance between people who talk, m. */
export const CHAT_M = 0.95;

const SHARE = { walk: 0.24, chat: 0.42, stand: 0.52, wave: 0.55, curious: 0.6 };
const SALT = { company: 30, wave: 31, curious: 32, wait: 33, partner: 34, lane: 35 };

export function createMood(): Mood {
  return {
    waitS: 0,
    faceYaw: null,
    company: 'none',
    partner: 0,
    follows: false,
    laneM: 0,
    sideM: 0,
    hopS: Infinity,
    hopTo: 0,
    waveS: 0,
    waveRestS: 0,
    gazing: false,
    gazeX: 0,
    gazeZ: 0,
  };
}

const between = (id: number, salt: number, from: number, to: number): number =>
  from + (to - from) * personRoll(id, salt);

/** Whether somebody comes along with this person, and what the two do. */
export function companyOf(id: number, running: boolean): Company {
  const roll = personRoll(id, SALT.company);
  if (running) return 'none';
  return roll < SHARE.walk ? 'walk' : roll < SHARE.chat ? 'chat' : 'none';
}

/** Some people only stand about for a while before they walk on. */
export function startAlone(id: number, mood: Mood, laneYaw: number, running: boolean): void {
  const roll = personRoll(id, SALT.company);
  if (running || roll < SHARE.chat || roll >= SHARE.stand) return;
  mood.waitS = between(id, SALT.wait, 12, 45);
  mood.faceYaw = laneYaw + (personRoll(id, SALT.lane) < 0.5 ? 1 : -1) * (Math.PI / 2);
}

const FRIENDS: Record<PeopleCategory, readonly PeopleCategory[]> = {
  woman: ['girl', 'boy', 'man', 'woman'],
  man: ['girl', 'boy', 'woman'],
  teenGirl: ['teenGirl', 'teenBoy'],
  teenBoy: ['teenBoy', 'teenGirl'],
  girl: ['woman', 'girl', 'oldWoman'],
  boy: ['man', 'boy', 'oldMan'],
  oldWoman: ['oldWoman', 'oldMan', 'girl'],
  oldMan: ['oldWoman', 'oldMan', 'boy'],
};
export function friendOf(id: number, category: PeopleCategory): PeopleCategory {
  const friends = FRIENDS[category];
  return friends[Math.floor(personRoll(id, SALT.partner) * friends.length)]!;
}

/** Puts two people side by side; the second one follows. */
export function walkTogether(leader: Walker, friend: Walker): void {
  for (const [who, other, side] of [
    [leader, friend, 1],
    [friend, leader, -1],
  ] as const) {
    who.mood.company = 'walk';
    who.mood.partner = other.id;
    who.mood.laneM = who.mood.sideM = side * TOGETHER_M;
  }
  friend.mood.follows = true;
}

/** Two people who met and talk; `s` grows from the first one to the second. */
export function talkTogether(first: Walker, second: Walker, laneYaw: number): void {
  const waitS = between(first.id, SALT.wait, 25, 80);
  for (const [who, other, yaw] of [
    [first, second, laneYaw],
    [second, first, laneYaw + Math.PI],
  ] as const) {
    who.mood.company = 'chat';
    who.mood.partner = other.id;
    who.mood.waitS = waitS;
    who.mood.faceYaw = yaw;
  }
}

/** Stops for a moment, as people do where the pavement ends. */
export function pauseAtEnd(id: number, mood: Mood): void {
  if (mood.waitS <= 0) mood.waitS = between(id, SALT.wait, 1.2, 4);
}

/** Ends a talk and forgets the direction to look in. */
function walkOn(mood: Mood): void {
  mood.waitS = 0;
  mood.faceYaw = null;
  if (mood.company === 'chat') mood.company = 'none';
}

/** Which way to hop from a car that is about to pass close by: -1, 0 (stay) or 1 along the lane's side. */
export function hopSide(who: Walker, car: MovingBody, dt: number): -1 | 0 | 1 {
  const dx = car.to.x - car.from.x;
  const dz = car.to.z - car.from.z;
  const travel = Math.hypot(dx, dz);
  const speed = travel / dt;
  if (speed < FAST_CAR_MPS) return 0;
  const ux = dx / travel;
  const uz = dz / travel;
  const rx = who.x - car.to.x;
  const rz = who.z - car.to.z;
  const ahead = rx * ux + rz * uz - car.length / 2;
  if (ahead < 0 || ahead > speed * NOTICE_AHEAD_S) return 0;
  const beside = rx * -uz + rz * ux;
  const gap = Math.abs(beside) - car.width / 2;
  if (gap < -car.width / 2 + NO_ESCAPE_M || gap > CLOSE_PASS_M) return 0;
  // The side of the lane that leads away from the car's path.
  const away = Math.sign(beside);
  const across = -who.laneZ * -uz * away + who.laneX * ux * away;
  return across >= 0 ? 1 : -1;
}

function lookAt(mood: Mood, x: number, z: number): void {
  mood.gazing = true;
  mood.gazeX = x;
  mood.gazeZ = z;
}

function noticeCars(who: Walker, dt: number, vehicles: readonly MovingBody[]): void {
  const { mood } = who;
  let nearest = LOOK_AT_CAR_M;
  for (const car of vehicles) {
    const dx = car.to.x - who.x;
    const dz = car.to.z - who.z;
    if (Math.abs(dx) > CAR_NOTICE_RANGE_M || Math.abs(dz) > CAR_NOTICE_RANGE_M) continue;
    const distance = Math.hypot(dx, dz);
    const speed = Math.hypot(car.to.x - car.from.x, car.to.z - car.from.z) / dt;
    if (distance < nearest && speed > FAST_CAR_MPS) {
      nearest = distance;
      lookAt(mood, car.to.x, car.to.z);
    }
    if (mood.hopS <= HOP_OUT_S + HOP_BACK_S) continue;
    const side = hopSide(who, car, dt);
    if (side === 0) continue;
    mood.hopS = 0;
    mood.hopTo = side * HOP_M;
  }
}

function noticeViewer(who: Walker, viewer: Viewer): void {
  const { mood, id } = who;
  const dx = viewer.x - who.x;
  const dz = viewer.z - who.z;
  const distance = Math.hypot(dx, dz);
  if (distance > WAVE_M || viewer.speed > CALM_VIEWER_MPS) return;
  const inFront = (-Math.sin(who.yaw) * dx - Math.cos(who.yaw) * dz) / (distance || 1);
  if (inFront < -0.1) return;
  const trait = mood.plan?.character;
  if (trait === 'private') return;
  if (
    distance < LOOK_AT_VIEWER_M &&
    (trait === 'curious' || personRoll(id, SALT.curious) < SHARE.curious)
  )
    lookAt(mood, viewer.x, viewer.z);
  if (mood.waveRestS <= 0 && (trait === 'outgoing' || personRoll(id, SALT.wave) < SHARE.wave)) {
    mood.waveS = WAVE_S;
    mood.waveRestS = WAVE_REST_S * between(id, SALT.wait, 0.7, 1.4);
  }
  if (mood.waveS > 0) lookAt(mood, viewer.x, viewer.z);
}

/** One step of a person who is on their feet. */
export function stepMood(
  who: Walker,
  partner: Walker | undefined,
  dt: number,
  viewer: Viewer,
  vehicles: readonly MovingBody[] | undefined,
): void {
  const { mood } = who;
  mood.gazing = false;
  mood.waveS = Math.max(0, mood.waveS - dt);
  mood.waveRestS = Math.max(0, mood.waveRestS - dt);
  if (mood.waitS > 0) {
    mood.waitS -= dt;
    if (mood.waitS <= 0) walkOn(mood);
  }
  if (mood.company === 'chat') {
    if (partner?.mood.company === 'chat') lookAt(mood, partner.x, partner.z);
    else walkOn(mood);
  } else if (
    partner &&
    mood.company === 'walk' &&
    mood.plan?.party &&
    (mood.waitS > 0 ||
      partner.mood.waitS > 0 ||
      (mood.plan.party === 'family' && Math.hypot(who.x - partner.x, who.z - partner.z) > 1.5))
  ) {
    lookAt(mood, partner.x, partner.z);
  } else noticeViewer(who, viewer);
  if (vehicles?.length) noticeCars(who, dt, vehicles);

  mood.hopS += dt;
  if (mood.hopS >= HOP_OUT_S + HOP_BACK_S) mood.sideM = mood.laneM;
  else {
    const out = Math.min(1, mood.hopS / HOP_OUT_S);
    const back = Math.max(0, (mood.hopS - HOP_OUT_S) / HOP_BACK_S);
    const share = out * (2 - out) * (1 - back * back * (3 - 2 * back));
    mood.sideM = mood.laneM + mood.hopTo * share;
  }
}

/** Contact with a car ends whatever they were doing. */
export function interrupt(mood: Mood): void {
  walkOn(mood);
  mood.waveS = 0;
  mood.gazing = false;
  mood.hopS = Infinity;
  mood.sideM = mood.laneM;
}
