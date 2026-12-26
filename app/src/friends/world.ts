import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Session } from '../app/session';
import { frontWheelAngle } from '../drive/hero/hero-car';
import { CYBERTRUCK_MODEL } from '../drive/water-rules';
import { MOTION_FLAG, type Motion } from '../net/motion';
import type { Player } from '../net/protocol';
import type { RoomLink } from '../net/room-link';
import { normalizeLook } from '../render/avatars/player-look';
import { carKind } from '../replay/kind-car';
import { heliKind } from '../replay/kind-craft';
import { heroKind } from '../replay/kind-hero';
import type { Puppet } from '../replay/kinds';
import { CAR_KINDS, CAR_PAINTS } from '../traffic/car-model';
import { sample, STALE_MS, type Sample } from './smoothing';

const CYBER = 'hero-cybertruck';
const LABEL_RANGE_M = 120;
const DRAW_RANGE_M = 600;
const MAX_SPEED_MPS = 140;
const MAX_BUFFER = 16;
const WALK_LABEL_M = 2.2;
const HELI_LABEL_M = 4;
interface Actor {
  key: string;
  body: Puppet;
  label: HTMLElement;
}

function capture(s: Session, seq: number, time: number, last?: Motion): Motion | null {
  const heli = s.heliActive ? s.helicopter : null;
  const car = s.driveActive ? s.drive : null;
  const foot = s.site?.get() ?? s.current;
  const pose = heli?.pose() ?? car?.pose() ?? foot;
  if (!pose) return null;
  const { x, y, z, yaw } = pose;
  const seconds = last ? (time - last.time) / 1000 : 0;
  const moving =
    last && seconds > 0 && Math.hypot(x - last.x, y - last.y, z - last.z) < seconds * MAX_SPEED_MPS;
  return {
    x,
    y,
    z,
    yaw,
    time,
    seq,
    mode: heli ? 'heli' : car ? 'car' : s.buses?.aboard() ? 'rider' : 'foot',
    flags: heli?.wrecked
      ? MOTION_FLAG.WRECKED
      : !car && !heli && !foot?.grounded
        ? MOTION_FLAG.AIR
        : 0,
    vx: moving ? (x - last.x) / seconds : 0,
    vy: moving ? (y - last.y) / seconds : 0,
    vz: moving ? (z - last.z) / seconds : 0,
    extra: [car ? frontWheelAngle(car.motion()) : 0, foot?.swimming ? 1 : 0, 0, 0],
  };
}

function carInfo(s: Session, p: Player) {
  const car = p.car;
  if (!car || !CAR_KINDS.some(k => k === car.kind)) return '';
  const model = car.model === CYBER ? CYBERTRUCK_MODEL : car.model;
  const known = model === CYBERTRUCK_MODEL || s.carLibrary?.specs.some(spec => spec.id === model);
  return [car.kind, car.paint % CAR_PAINTS.length, known ? model : ''].join('|');
}

export async function world(s: Session, link: RoomLink) {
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
  link.motion = (id, m) => {
    if (!link.players.has(id) || id === link.you) return;
    const q = queues.get(id) ?? [];
    q.push({ at: performance.now(), m });
    if (q.length > MAX_BUFFER) q.shift();
    queues.set(id, q);
  };
  let last: Motion | undefined;
  let seq = 0;
  let next = 0;
  let look = '',
    vehicle = '',
    away = false;
  let roster = link.players;
  const visibility = () => {
    const hidden = document.hidden || !!s.replays?.playing;
    if (hidden !== away) {
      link.event({ k: 'away', on: hidden });
      away = hidden;
    }
  };
  document.addEventListener('visibilitychange', visibility);
  s.onDispose(() => {
    document.removeEventListener('visibilitychange', visibility);
    actors.forEach((_, id) => remove(id));
    for (const stage of [foot, car, heli]) stage.dispose();
  });
  function publish(now: number) {
    if (now < next || link.status || !s.current) return;
    next = now + link.interval;
    const m = capture(s, seq++, now + link.offset, last);
    if (!m) return;
    const appearance = JSON.stringify(s.look);
    if (look !== appearance) {
      look = appearance;
      link.event({ k: 'look', look: { ...s.look } });
    }
    const driven = m.mode === 'car' ? s.drivenCar : null;
    const info = driven
      ? {
          kind: driven.kind,
          paint: driven.paint,
          model: driven.model === CYBERTRUCK_MODEL ? CYBER : (driven.model ?? ''),
        }
      : null;
    const model = JSON.stringify(info);
    if (vehicle !== model) {
      if (info) link.event({ k: 'drive', key: null, car: info });
      else if (vehicle || link.players.get(link.you)?.car) {
        const { x, y, z, yaw } = last ?? m;
        link.event({ k: 'park', spot: { x, y, z, yaw } });
      }
      vehicle = model;
    }
    if (link.players.size > 1) link.move(m);
    last = m;
  }
  return (dt: number) => {
    const now = performance.now();
    if (roster !== link.players) {
      roster = link.players;
      look = vehicle = '';
      away = false;
      queues.clear();
      actors.forEach((_, id) => remove(id));
    }
    visibility();
    if (!away) publish(now);
    const camera = s.scene.activeCamera;
    if (!camera) return;
    const view = camera.viewport.toGlobal(innerWidth, innerHeight);
    for (const [id, q] of queues) {
      const p = link.players.get(id);
      if (!p || ((!p.away || p.lost || link.status) && now - q.at(-1)!.at > STALE_MS)) {
        remove(id);
        queues.delete(id);
        continue;
      }
      const m = sample(q, now);
      const point = new Vector3(m.x, m.y + (m.mode === 'heli' ? HELI_LABEL_M : WALK_LABEL_M), m.z);
      const distance = Vector3.Distance(camera.globalPosition, point);
      if (away || distance > DRAW_RANGE_M) {
        remove(id);
        continue;
      }
      const stage = m.mode === 'car' ? car : m.mode === 'heli' ? heli : foot;
      const info =
        stage === car ? carInfo(s, p) : stage === foot ? JSON.stringify(normalizeLook(p.look)) : '';
      const key = m.mode + info;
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
      actor.body.apply(
        {
          x: m.x,
          y: m.y,
          z: m.z,
          yaw: m.yaw,
          vy: m.vy,
          air: m.flags & MOTION_FLAG.AIR,
          swim: m.extra[1],
          wheels: m.extra[0],
          running: 1,
          wrecked: m.flags & MOTION_FLAG.WRECKED,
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
        const text =
          p.nick +
          (m.mode === 'rider' ? ' · в автобусі' : '') +
          (p.lost ? ' · немає зв’язку' : p.away ? ' · відійшов' : '');
        if (label.textContent !== text) label.textContent = text;
        label.style.transform =
          'translate(' + screen.x + 'px,' + screen.y + 'px) translate(-50%,-100%)';
      }
    }
  };
}
