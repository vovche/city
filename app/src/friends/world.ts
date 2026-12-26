import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Session } from '../app/session';
import { frontWheelAngle } from '../drive/hero/hero-car';
import { MOTION_FLAG, type Motion } from '../net/motion';
import type { Player } from '../net/protocol';
import type { RoomLink } from '../net/room-link';
import { normalizeLook } from '../render/avatars/player-look';
import { carKind } from '../replay/kind-car';
import { heliKind } from '../replay/kind-craft';
import { heroKind } from '../replay/kind-hero';
import type { Puppet } from '../replay/kinds';
import { CAR_KINDS, CAR_PAINTS, carDimensions, type CarKind } from '../traffic/car-model';
import { CYBER_MODEL, decodeCarModel, seatWorldPose } from './car-key';
import { createFriendsCars, type FriendsCars } from './cars';
import { createFriendsPassenger, type FriendsPassenger } from './passenger';
import { createFriendsRace, type FriendsRace } from './race';
import { sample, STALE_MS, type Sample } from './smoothing';
import { createFriendsSocial } from './social';

const LABEL_RANGE_M = 120;
const DRAW_RANGE_M = 600;
const MAX_SPEED_MPS = 140;
const MAX_BUFFER = 16;
const WALK_LABEL_M = 2.2;
const HELI_LABEL_M = 4;
const SEEN_MS = 2_000;

interface Actor {
  key: string;
  body: Puppet;
  label: HTMLElement;
}

export interface FriendsWorld {
  cars: FriendsCars;
  passenger: FriendsPassenger;
  race: FriendsRace;
  frame(dt: number): void;
}

function capture(
  s: Session,
  seq: number,
  time: number,
  last: Motion | undefined,
  carSeat: boolean,
): Motion | null {
  const heli = s.heliActive ? s.helicopter : null;
  const car = s.driveActive ? s.drive : null;
  const foot = s.site?.get() ?? s.current;
  const seat = !heli && !car && !carSeat ? (s.buses?.seat() ?? null) : null;
  const pose = heli?.pose() ?? car?.pose() ?? foot;
  if (!pose) return null;
  const { x, z } = pose;
  const y = seat ? seat.floorY : pose.y;
  const yaw = seat?.seated ? seat.yaw : pose.yaw;
  const dt = last ? (time - last.time) / 1000 : 0;
  const moving =
    last && dt > 0 && Math.hypot(x - last.x, y - last.y, z - last.z) < dt * MAX_SPEED_MPS;
  const air = !car && !heli && !seat && !carSeat && !foot?.grounded;
  const mode = heli ? 'heli' : car ? 'car' : seat || carSeat ? 'rider' : 'foot';
  const flags = heli?.wrecked ? MOTION_FLAG.WRECKED : air ? MOTION_FLAG.AIR : 0;
  return {
    ...{ x, y, z, yaw, time, seq, mode, flags },
    vx: moving ? (x - last.x) / dt : 0,
    vy: moving ? (y - last.y) / dt : 0,
    vz: moving ? (z - last.z) / dt : 0,
    extra: [
      car ? frontWheelAngle(car.motion()) : 0,
      !seat && !carSeat && foot?.swimming ? 1 : 0,
      seat ? (seat.seated ? 1 : -1) : carSeat ? 1 : 0,
      0,
    ],
  };
}

function carInfo(s: Session, p: Player) {
  const car = p.car;
  if (!car || !CAR_KINDS.some(k => k === car.kind)) return '';
  const model = decodeCarModel(car.model);
  const known = model === CYBER_MODEL || s.carLibrary?.specs.some(spec => spec.id === model);
  return [car.kind, car.paint % CAR_PAINTS.length, known ? model : ''].join('|');
}

function resolveSeat(
  s: Session,
  link: RoomLink,
  p: Player,
  getDriverPose: (id: number) => Motion | null,
) {
  if (!p.seat) return null;
  const driver = link.players.get(p.seat.driver);
  const carPose =
    p.seat.driver === link.you && s.driveActive && s.drive
      ? s.drive.pose()
      : driver?.car
        ? getDriverPose(p.seat.driver)
        : null;
  if (!carPose) return null;
  const dc = p.seat.driver === link.you ? s.drivenCar : driver?.car;
  const kind = (CAR_KINDS.some(k => k === dc?.kind) ? dc!.kind : 'sedan') as CarKind;
  const model = decodeCarModel(dc?.model ?? '');
  const seat = seatWorldPose(carPose, p.seat.place, carDimensions(kind, model || undefined));
  return { ...seat, labelY: carPose.y + WALK_LABEL_M + 0.3 * p.seat.place };
}

export async function world(s: Session, link: RoomLink): Promise<FriendsWorld> {
  const [foot, car, heli] = await Promise.all([
    heroKind.createStage(s),
    carKind.createStage(s),
    heliKind.createStage(s),
  ]);
  const queues = new Map<number, Sample[]>();
  const actors = new Map<number, Actor>();
  const remove = (id: number) => {
    const actor = actors.get(id);
    actor?.body.dispose();
    actor?.label.remove();
    actors.delete(id);
  };
  const getDriverPose = (id: number): Motion | null => {
    const q = queues.get(id);
    return q?.length ? sample(q, performance.now()) : null;
  };
  link.motion = (id, m) => {
    if (!link.players.has(id) || id === link.you) return;
    const q = queues.get(id) ?? [];
    q.push({ at: performance.now(), m });
    if (q.length > MAX_BUFFER) q.shift();
    queues.set(id, q);
  };
  let last: Motion | undefined;
  let seq = 0,
    next = 0,
    nextSeen = 0,
    look = '',
    lookId = -1,
    away = false,
    roster = link.players;
  const notify = (text: string): void => s.economy?.say(text);
  const visibility = () => {
    const hidden = document.hidden || !!s.replays?.playing;
    if (hidden !== away) {
      link.event({ k: 'away', on: hidden });
      away = hidden;
    }
  };
  const social = createFriendsSocial(s, link);
  const socialEvent = link.onEvent;
  const cars = createFriendsCars(s, link, notify);
  const passenger = createFriendsPassenger(s, link, getDriverPose, notify);
  const race = createFriendsRace(s, link, notify);
  link.onCars = () => cars.reconcile();
  link.onRace = () => race.sync();
  link.onEvent = (by, at, e, key) => {
    socialEvent?.(by, at, e, key);
    cars.onEvent(by, e, key);
    passenger.onEvent(by, e);
    race.onEvent(by, at, e);
  };
  link.denied = (id, why) => {
    if (id === lookId) [look, lookId] = ['', -1];
    cars.onDenied(id, why);
    passenger.onDenied(id, why);
    race.onDenied(id, why);
  };
  cars.reconcile();
  if (s.driveActive && s.drivenCar && !link.players.get(link.you)?.car)
    cars.onDrive(s.drivenCar, s.drivenCar.source);
  document.addEventListener('visibilitychange', visibility);
  s.onDispose(() => {
    document.removeEventListener('visibilitychange', visibility);
    link.motion = () => {};
    link.denied = link.onCars = link.onRace = undefined;
    social.dispose();
    link.onEvent = undefined;
    race.dispose();
    passenger.dispose();
    cars.dispose();
    actors.forEach((_, id) => remove(id));
    for (const stage of [foot, car, heli]) stage.dispose();
  });
  function publish(now: number) {
    if (link.status || !s.current || (now < next && now < nextSeen)) return;
    const m = capture(s, seq, now + link.offset, last, passenger.riding());
    if (!m) return;
    if (now >= nextSeen) {
      nextSeen = now + SEEN_MS;
      link.seen(m.x, m.z, m.mode);
    }
    if (now < next) return;
    next = now + link.motionInterval();
    seq++;
    const appearance = JSON.stringify(s.look);
    if (look !== appearance) {
      look = appearance;
      lookId = link.event({ k: 'look', look: { ...s.look } });
    }
    if (link.players.size > 1) link.move(m);
    last = m;
  }
  const frame = (dt: number) => {
    const now = performance.now();
    if (roster !== link.players) {
      roster = link.players;
      [look, lookId, away, nextSeen] = ['', -1, false, 0];
      queues.clear();
      social.reset();
      passenger.reset();
      race.reset();
      race.sync();
      cars.reset();
      cars.reconcile();
      actors.forEach((_, id) => remove(id));
    }
    social.prune(link.players, now);
    visibility();
    if (!away) publish(now);
    passenger.frame();
    race.frame();
    const camera = s.scene.activeCamera;
    if (!camera) return;
    const view = camera.viewport.toGlobal(innerWidth, innerHeight);
    for (const [id, q] of queues) {
      const p = link.players.get(id);
      if (!p || ((!p.away || p.lost || link.status) && now - q.at(-1)!.at > STALE_MS)) {
        remove(id);
        queues.delete(id);
        if (!p) social.clear(id);
        continue;
      }
      const m = sample(q, now);
      const seatPose = resolveSeat(s, link, p, getDriverPose);
      const inCar = seatPose !== null;
      const pose = seatPose ?? m;
      const labelY = seatPose
        ? seatPose.labelY
        : m.y + (m.mode === 'heli' ? HELI_LABEL_M : WALK_LABEL_M);
      const point = new Vector3(pose.x, labelY, pose.z);
      const distance = Vector3.Distance(camera.globalPosition, point);
      if (away || distance > DRAW_RANGE_M) {
        remove(id);
        continue;
      }
      const stageKind = inCar || m.mode === 'rider' ? 'foot' : m.mode;
      const stage = stageKind === 'car' ? car : stageKind === 'heli' ? heli : foot;
      const info =
        stage === car ? carInfo(s, p) : stage === foot ? JSON.stringify(normalizeLook(p.look)) : '';
      const key = stageKind + info;
      let actor = actors.get(id);
      if (actor?.key !== key) {
        remove(id);
        if (stage === car && !info) continue;
        const body = stage.puppet(info);
        if (!body) continue;
        const label = document.createElement('span');
        label.className = 'friend-name';
        document.body.append(label);
        actor = { key, body, label };
        actors.set(id, actor);
      }
      const riding = inCar || m.mode === 'rider';
      const activeEmote = stage === foot && !inCar ? social.emote(id, now) : null;
      const { x, y, z, yaw } = pose;
      actor.body.apply(
        {
          ...{ x, y, z, yaw, running: 1 },
          vy: riding ? 0 : m.vy,
          air: riding ? 0 : m.flags & MOTION_FLAG.AIR,
          swim: riding ? 0 : m.extra[1],
          wheels: inCar ? 0 : m.extra[0],
          wrecked: inCar ? 0 : m.flags & MOTION_FLAG.WRECKED,
          rider: riding ? 1 : 0,
          seated: inCar || (riding && m.extra[2] > 0.5) ? 1 : 0,
          emote: activeEmote ? activeEmote.index : 0,
          emoteS: activeEmote ? (now - activeEmote.startedAt) / 1000 : 0,
        },
        dt,
      );
      const screen = Vector3.Project(
        point,
        Matrix.IdentityReadOnly,
        s.scene.getTransformMatrix(),
        view,
      );
      const { label } = actor;
      label.hidden = distance > LABEL_RANGE_M || screen.z < 0 || screen.z > 1;
      if (!label.hidden) {
        const suffix = inCar ? ' · у машині' : m.mode === 'rider' ? ' · в автобусі' : '';
        const state = p.lost ? ' · немає зв’язку' : p.away ? ' · відійшов' : '';
        const text = p.nick + suffix + state + social.bubble(id, now);
        if (label.textContent !== text) label.textContent = text;
        label.style.transform = `translate(${screen.x}px,${screen.y}px) translate(-50%,-100%)`;
      }
    }
  };
  return { cars, passenger, race, frame };
}
